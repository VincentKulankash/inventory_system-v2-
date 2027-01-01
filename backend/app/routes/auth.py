from flask import Blueprint, g, jsonify, request, session
from flask_login import current_user, login_required
from flask_wtf.csrf import generate_csrf

from app.services.auth_service import (
    authenticate_user,
    build_session_payload,
    logout_current_user,
    normalize_email,
)
from app.services.totp_service import is_valid_totp_format

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.route("/csrf-token", methods=["GET"])
def csrf_token():
    if "csrf_token" not in session:
        g.pop("csrf_token", None)
    return jsonify({"csrf_token": generate_csrf()}), 200


@auth_bp.route("/login", methods=["POST"])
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
