from dataclasses import dataclass

from flask import session
from werkzeug.security import generate_password_hash

from app.extensions import db
from app.models import User
from app.services.auth_service import logout_current_user, normalize_email
from app.services.email_service import (
    send_recovery_notification_email,
    send_verification_code_email,
)
from app.services.onboarding_service import MIN_PASSWORD_LENGTH, ONBOARDING_USER_ID_KEY
from app.services.verification_service import (
    issue_verification_code,
    verify_verification_code,
)

GENERIC_RECOVERY_RESPONSE = (
    "If the account and verified recovery email match, a recovery code has been sent."
)


@dataclass(frozen=True)
class RecoveryResult:
    ok: bool
    status_code: int = 200
    error: str | None = None
    data: dict | None = None


def request_account_recovery(raw_email: str, raw_recovery_email: str) -> RecoveryResult:
    """
    Request an account recovery code sent to the verified recovery email.
    Never discloses whether the account or recovery email exists.
    """
    email = normalize_email(raw_email)
    recovery_email = normalize_email(raw_recovery_email)

    user = User.query.filter_by(email=email).first()
    if (
        user
        and user.recovery_email
        and user.recovery_email == recovery_email
        and user.recovery_email_verified_at is not None
    ):
        code = issue_verification_code(
            user.user_id, "account_recovery", user.recovery_email
        )
        send_verification_code_email(user.recovery_email, code, "account_recovery")

    return RecoveryResult(
        ok=True,
        status_code=200,
        data={"message": GENERIC_RECOVERY_RESPONSE},
    )


def complete_account_recovery(
    raw_email: str,
    raw_recovery_email: str,
    code: str,
    new_password: str,
) -> RecoveryResult:
    """
    Verify recovery code, update password, invalidate old TOTP and all sessions,
    and require fresh TOTP re-enrolment before inventory access is allowed.
    """
    if len(new_password) < MIN_PASSWORD_LENGTH:
        return RecoveryResult(
            ok=False,
            status_code=400,
            error=f"Password must be at least {MIN_PASSWORD_LENGTH} characters",
        )

    email = normalize_email(raw_email)
    recovery_email = normalize_email(raw_recovery_email)

    user = User.query.filter_by(email=email).first()
    if (
        not user
        or not user.recovery_email
        or user.recovery_email != recovery_email
        or user.recovery_email_verified_at is None
    ):
        return RecoveryResult(
            ok=False,
            status_code=400,
            error="Invalid recovery details or code",
        )

    verification = verify_verification_code(
        user.user_id, "account_recovery", user.recovery_email, code
    )
    if not verification.valid:
        return RecoveryResult(
            ok=False,
            status_code=verification.status_code,
            error=verification.error,
        )

    # Reset password and invalidate previous TOTP + setup completion
    user.password_hash = generate_password_hash(new_password)
    user.totp_secret = None
    user.totp_enabled_at = None
    user.setup_completed_at = None
    db.session.commit()

    # Terminate any active session and switch to onboarding-only TOTP re-enrolment
    logout_current_user()
    session[ONBOARDING_USER_ID_KEY] = user.user_id

    send_recovery_notification_email(user.email)

    return RecoveryResult(
        ok=True,
        status_code=200,
        data={
            "message": "Password updated. Complete authenticator re-enrolment before logging in.",
            "next_step": "setup_totp",
        },
    )
