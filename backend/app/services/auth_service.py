from dataclasses import dataclass
from datetime import datetime, timezone

from flask import current_app, request, session
from flask_login import current_user, login_user, logout_user
from werkzeug.security import check_password_hash

from app.models import User
from app.services.totp_service import verify_totp_code

SESSION_CREATED_AT_KEY = "session_created_at"
LAST_ACTIVITY_AT_KEY = "last_activity_at"
AUTHENTICATED_AT_ISO_KEY = "authenticated_at"
SESSION_TOTP_EPOCH_KEY = "session_totp_epoch"

# Endpoints that inspect session/CSRF/health without refreshing idle timeout
PASSIVE_ENDPOINTS = frozenset({"auth.me", "auth.csrf_token", "auth.setup_status", "health"})


@dataclass(frozen=True)
class AuthResult:
    user: User | None
    error: str | None = None
    status_code: int = 200


def normalize_email(raw_email: str) -> str:
    return raw_email.strip().lower()


def _establish_authenticated_session(user: User) -> None:
    now = datetime.now(timezone.utc)
    now_ts = int(now.timestamp())

    session.clear()
    login_user(user, remember=False)
    session.permanent = True
    session[SESSION_CREATED_AT_KEY] = now_ts
    session[LAST_ACTIVITY_AT_KEY] = now_ts
    session[AUTHENTICATED_AT_ISO_KEY] = now.isoformat()
    if user.totp_enabled_at:
        session[SESSION_TOTP_EPOCH_KEY] = user.totp_enabled_at.isoformat()


def authenticate_user(email: str, password: str, totp_code: str) -> AuthResult:
    """Verify email, password, setup status, and TOTP code, then establish session."""
    normalized_email = normalize_email(email)
    user = User.query.filter_by(email=normalized_email).first()

    if not user or not check_password_hash(user.password_hash, password):
        return AuthResult(
            user=None,
            error="Invalid email, password, or authentication code",
            status_code=401,
        )

    if not user.is_setup_complete():
        return AuthResult(
            user=None,
            error="Administrator account setup is incomplete",
            status_code=403,
        )

    if not user.totp_secret or not verify_totp_code(user.totp_secret, totp_code):
        return AuthResult(
            user=None,
            error="Invalid email, password, or authentication code",
            status_code=401,
        )

    _establish_authenticated_session(user)
    return AuthResult(user=user, status_code=200)


def logout_current_user() -> None:
    """End the current user's authenticated session and clear session data."""
    logout_user()
    session.clear()


def _is_passive_polling_request() -> bool:
    if request.headers.get("X-Background-Poll", "").lower() == "true":
        return True
    return request.endpoint in PASSIVE_ENDPOINTS


def enforce_session_policy() -> None:
    """Enforce setup completeness, 3-hour idle timeout, and 7-day absolute lifetime."""
    if not current_user.is_authenticated:
        return

    if not current_user.is_setup_complete():
        logout_current_user()
        return

    expected_epoch = (
        current_user.totp_enabled_at.isoformat() if current_user.totp_enabled_at else None
    )
    if not expected_epoch or session.get(SESSION_TOTP_EPOCH_KEY) != expected_epoch:
        logout_current_user()
        return

    created_at = session.get(SESSION_CREATED_AT_KEY)
    last_activity = session.get(LAST_ACTIVITY_AT_KEY)
    if not isinstance(created_at, (int, float)) or not isinstance(
        last_activity, (int, float)
    ):
        logout_current_user()
        return

    now_ts = datetime.now(timezone.utc).timestamp()
    absolute_limit = current_app.config["PERMANENT_SESSION_LIFETIME"].total_seconds()
    idle_limit = current_app.config["SESSION_IDLE_TIMEOUT"].total_seconds()

    if (now_ts - created_at) >= absolute_limit or (now_ts - last_activity) >= idle_limit:
        logout_current_user()
        return

    if not _is_passive_polling_request():
        session[LAST_ACTIVITY_AT_KEY] = int(now_ts)


def build_session_payload(user: User) -> dict:
    return {
        "email": user.email,
        "displayName": "Store Administrator",
        "authenticatedAt": session.get(
            AUTHENTICATED_AT_ISO_KEY,
            datetime.now(timezone.utc).isoformat(),
        ),
        "authMode": "backend",
    }
