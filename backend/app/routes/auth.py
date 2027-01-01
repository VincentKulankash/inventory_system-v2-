
from flask import Blueprint, request, jsonify
from flask_login import current_user, login_required

from app.services.auth_service import (
    authenticate_user,
    logout_current_user
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}

    raw_email = data.get("email")
    email = raw_email.strip().lower() if isinstance(raw_email, str) else ""

    password = data.get("password")

    if not email or not password:
        return jsonify({
            "error": "Email and password are required"
            }), 400

    user = authenticate_user(email, password)

    if not user:
        return jsonify({
            "error": "Invalid email or password"
            }), 401

    return jsonify({
        "message": "Login successful",
        "user": {
            "user_id": user.user_id,
            "email": user.email
        }
    }), 200
