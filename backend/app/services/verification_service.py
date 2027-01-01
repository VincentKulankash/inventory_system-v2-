import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from flask import current_app

from app.extensions import db
from app.models import EmailVerificationCode

CODE_EXPIRY_MINUTES = 10
MAX_VERIFICATION_ATTEMPTS = 5

VALID_PURPOSES = frozenset(
    {"verify_primary_email", "verify_recovery_email", "account_recovery"}
)


@dataclass(frozen=True)
class CodeVerificationResult:
    valid: bool
    error: str | None = None
    status_code: int = 200


def _get_hmac_secret() -> bytes:
    secret = (
        current_app.config.get("VERIFICATION_CODE_SECRET")
        or current_app.config.get("SECRET_KEY")
    )
    if not secret:
        raise RuntimeError("VERIFICATION_CODE_SECRET or SECRET_KEY must be configured")
    return secret.encode("utf-8") if isinstance(secret, str) else secret


def _compute_code_digest(
    user_id: int,
    purpose: str,
    sent_to: str,
    code: str,
) -> str:
    message = f"{user_id}:{purpose}:{sent_to.strip().lower()}:{code.strip()}".encode()
    return hmac.new(_get_hmac_secret(), message, hashlib.sha256).hexdigest()


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def issue_verification_code(user_id: int, purpose: str, sent_to: str) -> str:
    """
    Generate a single-use 6-digit verification code valid for 10 minutes.
    Invalidates any prior unconsumed codes for the same user and purpose.
    """
    if purpose not in VALID_PURPOSES:
        raise ValueError(f"Invalid verification purpose: {purpose}")

    now = datetime.now(timezone.utc)
    normalized_recipient = sent_to.strip().lower()

    # Invalidate previous outstanding codes for the same user and purpose
    outstanding = EmailVerificationCode.query.filter_by(
        user_id=user_id,
        purpose=purpose,
        consumed_at=None,
    ).all()
    for prior in outstanding:
        prior.consumed_at = now

    raw_code = f"{secrets.randbelow(1_000_000):06d}"
    digest = _compute_code_digest(user_id, purpose, normalized_recipient, raw_code)

    record = EmailVerificationCode(
        user_id=user_id,
        code_digest=digest,
        purpose=purpose,
        sent_to=normalized_recipient,
        expires_at=now + timedelta(minutes=CODE_EXPIRY_MINUTES),
        attempts=0,
    )
    db.session.add(record)
    db.session.commit()
    return raw_code


def verify_verification_code(
    user_id: int,
    purpose: str,
    sent_to: str,
    raw_code: str,
) -> CodeVerificationResult:
    """
    Verify a 6-digit code against the latest unconsumed EmailVerificationCode record.
    Enforces 10-minute expiry, 5-attempt limit, and single-use consumption.
    """
    if purpose not in VALID_PURPOSES:
        return CodeVerificationResult(valid=False, error="Invalid verification purpose", status_code=400)

    if not isinstance(raw_code, str) or len(raw_code.strip()) != 6 or not raw_code.strip().isdigit():
        return CodeVerificationResult(valid=False, error="Verification code must be 6 digits", status_code=400)

    normalized_recipient = sent_to.strip().lower()
    record = (
        EmailVerificationCode.query.filter_by(
            user_id=user_id,
            purpose=purpose,
            sent_to=normalized_recipient,
            consumed_at=None,
        )
        .order_by(EmailVerificationCode.created_at.desc(), EmailVerificationCode.code_id.desc())
        .first()
    )

    if not record:
        return CodeVerificationResult(
            valid=False,
            error="Invalid or expired verification code",
            status_code=400,
        )

    now = datetime.now(timezone.utc)
    if _as_utc(record.expires_at) <= now:
        record.consumed_at = now
        db.session.commit()
        return CodeVerificationResult(
            valid=False,
            error="Verification code has expired",
            status_code=400,
        )

    if record.attempts >= MAX_VERIFICATION_ATTEMPTS:
        record.consumed_at = now
        db.session.commit()
        return CodeVerificationResult(
            valid=False,
            error="Maximum verification attempts exceeded. Please request a new code.",
            status_code=429,
        )

    expected_digest = _compute_code_digest(user_id, purpose, normalized_recipient, raw_code)
    if not hmac.compare_digest(record.code_digest, expected_digest):
        record.attempts += 1
        if record.attempts >= MAX_VERIFICATION_ATTEMPTS:
            record.consumed_at = now
            db.session.commit()
            return CodeVerificationResult(
                valid=False,
                error="Maximum verification attempts exceeded. Please request a new code.",
                status_code=429,
            )
        db.session.commit()
        return CodeVerificationResult(
            valid=False,
            error="Invalid verification code",
            status_code=400,
        )

    record.consumed_at = now
    db.session.commit()
    return CodeVerificationResult(valid=True, status_code=200)
