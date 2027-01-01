from flask import Blueprint, g, jsonify, request, session
from flask_limiter.util import get_remote_address
from flask_login import current_user, login_required
from flask_wtf.csrf import generate_csrf

from app.extensions import limiter
from app.services.auth_service import (
    authenticate_user,
    build_session_payload,
    logout_current_user,
    normalize_email,
)
from app.services.onboarding_service import (
    confirm_totp_setup,
    get_setup_status,
    init_totp_setup,
    register_first_admin,
    resend_setup_code,
    set_recovery_email,
    verify_primary_email,
    verify_recovery_email,
)
from app.services.recovery_service import (
    complete_account_recovery,
    request_account_recovery,
)
from app.services.totp_service import is_valid_totp_format

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


def _rate_limit_ip() -> str:
    return get_remote_address() or "unknown"


def _rate_limit_ip_email() -> str:
    data = request.get_json(silent=True) or {}
    raw_email = data.get("email") if isinstance(data, dict) else ""
    email = normalize_email(raw_email) if isinstance(raw_email, str) else ""
    return f"{_rate_limit_ip()}:{email}"


def _rate_limit_ip_email_purpose() -> str:
    data = request.get_json(silent=True) or {}
    raw_email = data.get("email") if isinstance(data, dict) else ""
    raw_purpose = data.get("purpose") if isinstance(data, dict) else ""
    email = normalize_email(raw_email) if isinstance(raw_email, str) else ""
    purpose = raw_purpose.strip() if isinstance(raw_purpose, str) else ""
    return f"{_rate_limit_ip()}:{email}:{purpose}"


@auth_bp.route("/csrf-token", methods=["GET"])
def csrf_token():
    if "csrf_token" not in session:
        g.pop("csrf_token", None)
    return jsonify({"csrf_token": generate_csrf()}), 200


@auth_bp.route("/login", methods=["POST"])
@limiter.limit("5 per 15 minutes", key_func=_rate_limit_ip_email)
@limiter.limit("20 per hour", key_func=_rate_limit_ip)
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body"}), 400

    raw_email = data.get("email")
    email = normalize_email(raw_email) if isinstance(raw_email, str) else ""
    password = data.get("password")
    raw_totp = data.get("totp_code")
    totp_code = raw_totp.strip() if isinstance(raw_totp, str) else ""

    if not email or not isinstance(password, str) or not password:
        return jsonify({"error": "Email and password are required"}), 400

    if not totp_code:
        return jsonify({"error": "Authentication code is required"}), 400

    if not is_valid_totp_format(totp_code):
        return jsonify({"error": "Authentication code must be 6 digits"}), 400

    result = authenticate_user(email, password, totp_code)

    if not result.user:
        return jsonify({"error": result.error}), result.status_code

    return (
        jsonify(
            {
                "message": "Login successful",
                "user": {
                    "user_id": result.user.user_id,
                    "email": result.user.email,
                },
                "session": build_session_payload(result.user),
            }
        ),
        200,
    )


@auth_bp.route("/logout", methods=["POST"])
@login_required
def logout():
    logout_current_user()
    return jsonify({"message": "Logout successful"}), 200


@auth_bp.route("/me", methods=["GET"])
@login_required
def me():
    return (
        jsonify(
            {
                "user": {
                    "user_id": current_user.user_id,
                    "email": current_user.email,
                },
                "session": build_session_payload(current_user),
            }
        ),
        200,
    )


# ─────────────────────────────────────────
# FIRST-ADMINISTRATOR ONBOARDING
# ─────────────────────────────────────────
@auth_bp.route("/setup/status", methods=["GET"])
def setup_status():
    return jsonify(get_setup_status()), 200


@auth_bp.route("/setup/register", methods=["POST"])
def setup_register():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body"}), 400

    raw_email = data.get("email")
    password = data.get("password")
    if not isinstance(raw_email, str) or not isinstance(password, str):
        return jsonify({"error": "Email and password are required"}), 400

    result = register_first_admin(raw_email, password)
    if not result.ok:
        return jsonify({"error": result.error}), result.status_code
    return jsonify(result.data), result.status_code


@auth_bp.route("/setup/verify-primary-email", methods=["POST"])
def setup_verify_primary_email():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body"}), 400

    raw_email = data.get("email") if isinstance(data.get("email"), str) else None
    code = data.get("code")
    if not isinstance(code, str) or not code.strip():
        return jsonify({"error": "Verification code is required"}), 400

    result = verify_primary_email(raw_email, code)
    if not result.ok:
        return jsonify({"error": result.error}), result.status_code
    return jsonify(result.data), result.status_code


@auth_bp.route("/setup/totp/init", methods=["POST"])
def setup_totp_init():
    data = request.get_json(silent=True) or {}
    raw_email = data.get("email") if isinstance(data, dict) and isinstance(data.get("email"), str) else None

    result = init_totp_setup(raw_email)
    if not result.ok:
        return jsonify({"error": result.error}), result.status_code
    return jsonify(result.data), result.status_code


@auth_bp.route("/setup/totp/confirm", methods=["POST"])
def setup_totp_confirm():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body"}), 400

    raw_email = data.get("email") if isinstance(data.get("email"), str) else None
    totp_code = data.get("totp_code")
    if not isinstance(totp_code, str) or not totp_code.strip():
        return jsonify({"error": "Authenticator code is required"}), 400

    result = confirm_totp_setup(totp_code, raw_email)
    if not result.ok:
        return jsonify({"error": result.error}), result.status_code
    return jsonify(result.data), result.status_code


@auth_bp.route("/setup/recovery-email", methods=["POST"])
def setup_recovery_email():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body"}), 400

    recovery_email = data.get("recovery_email")
    raw_email = data.get("email") if isinstance(data.get("email"), str) else None
    if not isinstance(recovery_email, str) or not recovery_email.strip():
        return jsonify({"error": "Recovery email is required"}), 400

    result = set_recovery_email(recovery_email, raw_email)
    if not result.ok:
        return jsonify({"error": result.error}), result.status_code
    return jsonify(result.data), result.status_code


@auth_bp.route("/setup/verify-recovery-email", methods=["POST"])
def setup_verify_recovery_email():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body"}), 400

    code = data.get("code")
    raw_email = data.get("email") if isinstance(data.get("email"), str) else None
    if not isinstance(code, str) or not code.strip():
        return jsonify({"error": "Verification code is required"}), 400

    result = verify_recovery_email(code, raw_email)
    if not result.ok:
        return jsonify({"error": result.error}), result.status_code
    return jsonify(result.data), result.status_code


@auth_bp.route("/setup/resend-code", methods=["POST"])
@limiter.limit("3 per 15 minutes", key_func=_rate_limit_ip_email_purpose)
def setup_resend_code():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body"}), 400

    raw_email = data.get("email") if isinstance(data.get("email"), str) else None
    purpose = data.get("purpose")
    if not isinstance(purpose, str) or not purpose.strip():
        return jsonify({"error": "Verification purpose is required"}), 400

    result = resend_setup_code(raw_email, purpose.strip())
    if not result.ok:
        return jsonify({"error": result.error}), result.status_code
    return jsonify(result.data), result.status_code


# ─────────────────────────────────────────
# ACCOUNT RECOVERY
# ─────────────────────────────────────────
@auth_bp.route("/recovery/request", methods=["POST"])
@limiter.limit("3 per 15 minutes", key_func=_rate_limit_ip_email)
def recovery_request():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body"}), 400

    raw_email = data.get("email")
    raw_recovery = data.get("recovery_email")
    if not isinstance(raw_email, str) or not isinstance(raw_recovery, str):
        return jsonify({"error": "Account email and recovery email are required"}), 400

    result = request_account_recovery(raw_email, raw_recovery)
    return jsonify(result.data), result.status_code


@auth_bp.route("/recovery/verify", methods=["POST"])
def recovery_verify():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON request body"}), 400

    raw_email = data.get("email")
    raw_recovery = data.get("recovery_email")
    code = data.get("code")
    new_password = data.get("new_password")

    if (
        not isinstance(raw_email, str)
        or not isinstance(raw_recovery, str)
        or not isinstance(code, str)
        or not isinstance(new_password, str)
    ):
        return jsonify(
            {"error": "Email, recovery email, code, and new password are required"}
        ), 400

    result = complete_account_recovery(raw_email, raw_recovery, code, new_password)
    if not result.ok:
        return jsonify({"error": result.error}), result.status_code
    return jsonify(result.data), result.status_code
