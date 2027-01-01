import re
from dataclasses import dataclass
from datetime import datetime, timezone

from flask import session
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db
from app.models import User
from app.services.auth_service import normalize_email
from app.services.email_service import send_verification_code_email
from app.services.totp_service import (
    build_totp_provisioning_uri,
    encrypt_totp_secret,
    generate_totp_secret,
    verify_totp_code,
)
from app.services.verification_service import (
    issue_verification_code,
    verify_verification_code,
)

ONBOARDING_USER_ID_KEY = "onboarding_user_id"
EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")
MIN_PASSWORD_LENGTH = 8


@dataclass(frozen=True)
class OnboardingResult:
    ok: bool
    status_code: int = 200
    error: str | None = None
    data: dict | None = None


def is_valid_email_format(email: str) -> bool:
    return bool(EMAIL_REGEX.match(email))


def _acquire_admin_registration_lock() -> None:
    """Serialize first-administrator creation on PostgreSQL."""
    if db.engine.dialect.name == "postgresql":
        db.session.execute(text("SELECT pg_advisory_xact_lock(90421001)"))


def get_next_onboarding_step(user: User | None) -> str:
    if not user:
        return "register"
    if not user.email_verified_at:
        return "verify_primary_email"
    if not user.totp_secret or not user.totp_enabled_at:
        return "setup_totp"
    if not user.recovery_email or not user.recovery_email_verified_at:
        return "verify_recovery_email"
    if not user.setup_completed_at:
        return "complete"
    return "complete"


def get_setup_status() -> dict:
    user = User.query.order_by(User.user_id.asc()).first()
    if not user:
        return {
            "has_admin": False,
            "setup_complete": False,
            "next_step": "register",
        }

    setup_complete = user.is_setup_complete()
    payload: dict = {
        "has_admin": True,
        "setup_complete": setup_complete,
        "next_step": "complete" if setup_complete else get_next_onboarding_step(user),
    }
    if not setup_complete:
        payload["email"] = user.email
    return payload


def _resolve_onboarding_user(email: str | None = None) -> User | None:
    onboarding_id = session.get(ONBOARDING_USER_ID_KEY)
    if onboarding_id:
        user = db.session.get(User, onboarding_id)
        if user and not user.is_setup_complete():
            return user

    if email:
        normalized = normalize_email(email)
        user = User.query.filter_by(email=normalized).first()
        if user and not user.is_setup_complete():
            return user

    return None


def register_first_admin(raw_email: str, password: str) -> OnboardingResult:
    email = normalize_email(raw_email)
    if not is_valid_email_format(email):
        return OnboardingResult(ok=False, status_code=400, error="Enter a valid email address")

    if len(password) < MIN_PASSWORD_LENGTH:
        return OnboardingResult(
            ok=False,
            status_code=400,
            error=f"Password must be at least {MIN_PASSWORD_LENGTH} characters",
        )

    _acquire_admin_registration_lock()
    existing_users = User.query.order_by(User.user_id.asc()).all()

    if existing_users:
        existing = existing_users[0]
        if existing.is_setup_complete():
            return OnboardingResult(
                ok=False,
                status_code=409,
                error="Administrator account already exists",
            )

        # Allow interrupted setup to resume only if same email + password
        if existing.email != email or not check_password_hash(existing.password_hash, password):
            return OnboardingResult(
                ok=False,
                status_code=409,
                error="Administrator setup is already in progress",
            )

        session[ONBOARDING_USER_ID_KEY] = existing.user_id
        if not existing.email_verified_at:
            code = issue_verification_code(
                existing.user_id, "verify_primary_email", existing.email
            )
            send_verification_code_email(existing.email, code, "verify_primary_email")

        return OnboardingResult(
            ok=True,
            status_code=200,
            data={
                "message": "Resumed administrator setup",
                "next_step": get_next_onboarding_step(existing),
                "email": existing.email,
            },
        )

    user = User(
        email=email,
        password_hash=generate_password_hash(password),
    )
    try:
        db.session.add(user)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return OnboardingResult(
            ok=False,
            status_code=409,
            error="Administrator account already exists",
        )

    session[ONBOARDING_USER_ID_KEY] = user.user_id
    code = issue_verification_code(user.user_id, "verify_primary_email", user.email)
    send_verification_code_email(user.email, code, "verify_primary_email")

    return OnboardingResult(
        ok=True,
        status_code=201,
        data={
            "message": "Administrator registered. Verify your primary email to continue.",
            "next_step": "verify_primary_email",
            "email": user.email,
        },
    )


def verify_primary_email(raw_email: str | None, code: str) -> OnboardingResult:
    user = _resolve_onboarding_user(raw_email)
    if not user:
        return OnboardingResult(ok=False, status_code=404, error="No pending setup found")

    if user.email_verified_at:
        session[ONBOARDING_USER_ID_KEY] = user.user_id
        return OnboardingResult(
            ok=True,
            status_code=200,
            data={
                "message": "Primary email already verified",
                "next_step": get_next_onboarding_step(user),
            },
        )

    verification = verify_verification_code(
        user.user_id, "verify_primary_email", user.email, code
    )
    if not verification.valid:
        return OnboardingResult(
            ok=False,
            status_code=verification.status_code,
            error=verification.error,
        )

    user.email_verified_at = datetime.now(timezone.utc)
    db.session.commit()
    session[ONBOARDING_USER_ID_KEY] = user.user_id

    return OnboardingResult(
        ok=True,
        status_code=200,
        data={
            "message": "Primary email verified",
            "next_step": get_next_onboarding_step(user),
        },
    )


def init_totp_setup(raw_email: str | None = None) -> OnboardingResult:
    user = _resolve_onboarding_user(raw_email)
    if not user:
        return OnboardingResult(ok=False, status_code=404, error="No pending setup found")

    if not user.email_verified_at:
        return OnboardingResult(
            ok=False,
            status_code=403,
            error="Verify primary email before configuring authenticator",
        )

    if user.totp_enabled_at:
        return OnboardingResult(
            ok=False,
            status_code=409,
            error="Authenticator is already enabled",
        )

    secret = generate_totp_secret()
    user.totp_secret = encrypt_totp_secret(secret)
    user.totp_enabled_at = None
    db.session.commit()
    session[ONBOARDING_USER_ID_KEY] = user.user_id

    uri = build_totp_provisioning_uri(secret, user.email)
    return OnboardingResult(
        ok=True,
        status_code=200,
        data={
            "message": "Scan the authenticator QR/URI and confirm with a 6-digit code.",
            "provisioning_uri": uri,
            "next_step": "setup_totp",
        },
    )


def confirm_totp_setup(totp_code: str, raw_email: str | None = None) -> OnboardingResult:
    user = _resolve_onboarding_user(raw_email)
    if not user:
        return OnboardingResult(ok=False, status_code=404, error="No pending setup found")

    if not user.email_verified_at or not user.totp_secret:
        return OnboardingResult(
            ok=False,
            status_code=400,
            error="Initialize authenticator setup before confirming",
        )

    if not verify_totp_code(user.totp_secret, totp_code):
        return OnboardingResult(
            ok=False,
            status_code=400,
            error="Invalid authenticator code",
        )

    now = datetime.now(timezone.utc)
    user.totp_enabled_at = now

    # If recovery email was already verified (e.g. post-recovery re-enrolment), setup is complete
    if user.recovery_email and user.recovery_email_verified_at:
        user.setup_completed_at = now
        session.pop(ONBOARDING_USER_ID_KEY, None)
    else:
        session[ONBOARDING_USER_ID_KEY] = user.user_id

    db.session.commit()
    return OnboardingResult(
        ok=True,
        status_code=200,
        data={
            "message": "Authenticator enabled successfully",
            "setup_complete": user.is_setup_complete(),
            "next_step": get_next_onboarding_step(user),
        },
    )


def set_recovery_email(raw_recovery_email: str, raw_email: str | None = None) -> OnboardingResult:
    user = _resolve_onboarding_user(raw_email)
    if not user:
        return OnboardingResult(ok=False, status_code=404, error="No pending setup found")

    if not user.email_verified_at or not user.totp_enabled_at:
        return OnboardingResult(
            ok=False,
            status_code=403,
            error="Complete primary email verification and authenticator setup first",
        )

    recovery_email = normalize_email(raw_recovery_email)
    if not is_valid_email_format(recovery_email):
        return OnboardingResult(
            ok=False,
            status_code=400,
            error="Enter a valid recovery email address",
        )

    if recovery_email == user.email:
        return OnboardingResult(
            ok=False,
            status_code=400,
            error="Recovery email must be different from primary email",
        )

    user.recovery_email = recovery_email
    user.recovery_email_verified_at = None
    db.session.commit()
    session[ONBOARDING_USER_ID_KEY] = user.user_id

    code = issue_verification_code(
        user.user_id, "verify_recovery_email", user.recovery_email
    )
    send_verification_code_email(user.recovery_email, code, "verify_recovery_email")

    return OnboardingResult(
        ok=True,
        status_code=200,
        data={
            "message": "Verification code sent to recovery email",
            "next_step": "verify_recovery_email",
        },
    )


def verify_recovery_email(code: str, raw_email: str | None = None) -> OnboardingResult:
    user = _resolve_onboarding_user(raw_email)
    if not user:
        return OnboardingResult(ok=False, status_code=404, error="No pending setup found")

    if not user.recovery_email:
        return OnboardingResult(
            ok=False,
            status_code=400,
            error="Recovery email has not been set",
        )

    verification = verify_verification_code(
        user.user_id, "verify_recovery_email", user.recovery_email, code
    )
    if not verification.valid:
        return OnboardingResult(
            ok=False,
            status_code=verification.status_code,
            error=verification.error,
        )

    now = datetime.now(timezone.utc)
    user.recovery_email_verified_at = now
    if (
        user.email_verified_at
        and user.totp_secret
        and user.totp_enabled_at
        and user.recovery_email_verified_at
    ):
        user.setup_completed_at = now
        session.pop(ONBOARDING_USER_ID_KEY, None)

    db.session.commit()
    return OnboardingResult(
        ok=True,
        status_code=200,
        data={
            "message": "Recovery email verified. Administrator setup is complete.",
            "setup_complete": user.is_setup_complete(),
            "next_step": get_next_onboarding_step(user),
        },
    )


def resend_setup_code(raw_email: str | None, purpose: str) -> OnboardingResult:
    if purpose not in {"verify_primary_email", "verify_recovery_email"}:
        return OnboardingResult(ok=False, status_code=400, error="Invalid verification purpose")

    user = _resolve_onboarding_user(raw_email)
    if not user:
        return OnboardingResult(
            ok=True,
            status_code=200,
            data={"message": "If setup is pending, a verification code has been sent."},
        )

    target_email = user.email if purpose == "verify_primary_email" else user.recovery_email
    if not target_email:
        return OnboardingResult(
            ok=False,
            status_code=400,
            error="Target email address is not configured",
        )

    code = issue_verification_code(user.user_id, purpose, target_email)
    send_verification_code_email(target_email, code, purpose)
    return OnboardingResult(
        ok=True,
        status_code=200,
        data={"message": "If setup is pending, a verification code has been sent."},
    )
