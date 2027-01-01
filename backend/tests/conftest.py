from datetime import datetime, timezone

import pytest
from cryptography.fernet import Fernet
from werkzeug.security import generate_password_hash

from app import create_app
from app.extensions import db, limiter
from app.models import User
from app.services.totp_service import encrypt_totp_secret, generate_totp_secret


@pytest.fixture
def app():
    test_fernet_key = Fernet.generate_key().decode("utf-8")
    flask_app = create_app(
        {
            "TESTING": True,
            "SECRET_KEY": "test-secret-key-not-for-production",
            "TOTP_ENCRYPTION_KEY": test_fernet_key,
            "VERIFICATION_CODE_SECRET": "test-verification-hmac-secret",
            "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
            "SESSION_COOKIE_SECURE": False,
            "RATELIMIT_STORAGE_URI": "memory://",
        }
    )

    with flask_app.app_context():
        db.create_all()
        limiter.reset()

    yield flask_app

    with flask_app.app_context():
        limiter.reset()
        db.session.remove()
        db.drop_all()


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def admin_factory(app):
    def _create_admin(
        email: str = "admin@example.com",
        password: str = "StrongPass!123",
        recovery_email: str | None = "recovery@example.com",
        email_verified: bool = True,
        recovery_verified: bool = True,
        totp_enabled: bool = True,
        setup_completed: bool = True,
    ) -> tuple[User, str]:
        now = datetime.now(timezone.utc)
        raw_secret = generate_totp_secret()
        encrypted_secret = encrypt_totp_secret(raw_secret) if totp_enabled else None

        user = User(
            email=email,
            password_hash=generate_password_hash(password),
            email_verified_at=now if email_verified else None,
            recovery_email=recovery_email,
            recovery_email_verified_at=now if (recovery_email and recovery_verified) else None,
            totp_secret=encrypted_secret,
            totp_enabled_at=now if totp_enabled else None,
            setup_completed_at=now if setup_completed else None,
        )
        with app.app_context():
            db.session.add(user)
            db.session.commit()
            db.session.refresh(user)
        return user, raw_secret

    return _create_admin


def get_csrf_token(client) -> str:
    res = client.get("/api/auth/csrf-token")
    assert res.status_code == 200
    return res.get_json()["csrf_token"]
