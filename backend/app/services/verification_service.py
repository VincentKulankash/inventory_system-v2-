import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from flask import current_app
from sqlalchemy import case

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
    Atomically invalidates any prior unconsumed codes for the same user and purpose.
    """
    if purpose not in VALID_PURPOSES:
        raise ValueError(f"Invalid verification purpose: {purpose}")

    now = datetime.now(timezone.utc)
    normalized_recipient = sent_to.strip().lower()

    EmailVerificationCode.query.filter(
        EmailVerificationCode.user_id == user_id,
        EmailVerificationCode.purpose == purpose,
        EmailVerificationCode.consumed_at.is_(None),
    ).update({"consumed_at": now}, synchronize_session=False)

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
    Uses PostgreSQL row locking (SELECT FOR UPDATE) when available and atomic
    conditional SQL updates to prevent concurrent reuse or lost attempt counts.
    """
    if purpose not in VALID_PURPOSES:
        return CodeVerificationResult(valid=False, error="Invalid verification purpose", status_code=400)

    if not isinstance(raw_code, str) or len(raw_code.strip()) != 6 or not raw_code.strip().isdigit():
        return CodeVerificationResult(valid=False, error="Verification code must be 6 digits", status_code=400)

    normalized_recipient = sent_to.strip().lower()
    query = EmailVerificationCode.query.filter_by(
        user_id=user_id,
        purpose=purpose,
        sent_to=normalized_recipient,
        consumed_at=None,
    ).order_by(EmailVerificationCode.created_at.desc(), EmailVerificationCode.code_id.desc())

    if db.engine.dialect.name == "postgresql":
        query = query.with_for_update()

    record = query.first()
    if not record:
        return CodeVerificationResult(
            valid=False,
            error="Invalid or expired verification code",
            status_code=400,
        )

    now = datetime.now(timezone.utc)
    if _as_utc(record.expires_at) <= now:
        EmailVerificationCode.query.filter(
            EmailVerificationCode.code_id == record.code_id,
            EmailVerificationCode.consumed_at.is_(None),
        ).update({"consumed_at": now}, synchronize_session=False)
        db.session.commit()
        return CodeVerificationResult(
            valid=False,
            error="Verification code has expired",
            status_code=400,
        )

    if record.attempts >= MAX_VERIFICATION_ATTEMPTS:
        EmailVerificationCode.query.filter(
            EmailVerificationCode.code_id == record.code_id,
            EmailVerificationCode.consumed_at.is_(None),
        ).update({"consumed_at": now}, synchronize_session=False)
        db.session.commit()
        return CodeVerificationResult(
            valid=False,
            error="Maximum verification attempts exceeded. Please request a new code.",
            status_code=429,
        )

    expected_digest = _compute_code_digest(user_id, purpose, normalized_recipient, raw_code)
    if not hmac.compare_digest(record.code_digest, expected_digest):
        updated_rows = EmailVerificationCode.query.filter(
            EmailVerificationCode.code_id == record.code_id,
            EmailVerificationCode.consumed_at.is_(None),
            EmailVerificationCode.attempts < MAX_VERIFICATION_ATTEMPTS,
        ).update(
            {
                "attempts": EmailVerificationCode.attempts + 1,
                "consumed_at": case(
                    (EmailVerificationCode.attempts + 1 >= MAX_VERIFICATION_ATTEMPTS, now),
                    else_=None,
                ),
            },
            synchronize_session=False,
        )
        db.session.commit()

        if updated_rows == 0:
            return CodeVerificationResult(
                valid=False,
                error="Invalid or expired verification code",
                status_code=400,
            )

        refreshed = db.session.get(EmailVerificationCode, record.code_id)
        if refreshed and refreshed.attempts >= MAX_VERIFICATION_ATTEMPTS:
            return CodeVerificationResult(
                valid=False,
                error="Maximum verification attempts exceeded. Please request a new code.",
                status_code=429,
            )
        return CodeVerificationResult(
            valid=False,
            error="Invalid verification code",
            status_code=400,
        )

    # Atomic single-use consumption: only one concurrent caller can update 1 row
    consumed_rows = EmailVerificationCode.query.filter(
        EmailVerificationCode.code_id == record.code_id,
        EmailVerificationCode.consumed_at.is_(None),
        EmailVerificationCode.attempts < MAX_VERIFICATION_ATTEMPTS,
    ).update({"consumed_at": now}, synchronize_session=False)
    db.session.commit()

    if consumed_rows != 1:
        return CodeVerificationResult(
            valid=False,
            error="Invalid or expired verification code",
            status_code=400,
        )

    return CodeVerificationResult(valid=True, status_code=200)
