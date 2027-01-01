
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

import pyotp

from app.extensions import db
from app.models import EmailVerificationCode, User
from tests.conftest import get_csrf_token


def _last_outbox_code(app, purpose: str) -> str:
    outbox = app.extensions.get("email_outbox", [])
    matching = [
        item for item in outbox
        if item.get("type") == "verification_code" and item.get("purpose") == purpose
    ]
    assert matching, f"Expected verification email for purpose={purpose}"
    return matching[-1]["code"]


def _extract_secret_from_uri(uri: str) -> str:
    parsed = urlparse(uri)
    params = parse_qs(parsed.query)
    return params["secret"][0]


def _complete_full_onboarding(
    app, client, email="admin@example.com", recovery="backup@example.com"
):
    csrf = get_csrf_token(client)

    res_reg = client.post(
        "/api/auth/setup/register",
        json={"email": email, "password": "StrongPassword!1"},
        headers={"X-CSRFToken": csrf},
    )
    assert res_reg.status_code == 201

    # Registration clears the previous session, so obtain a fresh CSRF token.
    csrf = get_csrf_token(client)

    primary_code = _last_outbox_code(app, "verify_primary_email")

    # Verify raw code is never stored in EmailVerificationCode.
    with app.app_context():
        stored = EmailVerificationCode.query.first()
        assert stored is not None
        assert stored.code_digest != primary_code
        assert len(stored.code_digest) == 64

    res_v1 = client.post(
        "/api/auth/setup/verify-primary-email",
        json={"email": email, "code": primary_code},
        headers={"X-CSRFToken": csrf},
    )
    assert res_v1.status_code == 200

    res_totp_init = client.post(
        "/api/auth/setup/totp/init",
        json={"email": email},
        headers={"X-CSRFToken": csrf},
    )
    assert res_totp_init.status_code == 200
    secret = _extract_secret_from_uri(
        res_totp_init.get_json()["provisioning_uri"]
    )

    # Cannot access protected endpoints before setup completion.
    assert client.get("/api/auth/me").status_code == 401

    totp_code = pyotp.TOTP(secret).now()
    res_totp_confirm = client.post(
        "/api/auth/setup/totp/confirm",
        json={"email": email, "totp_code": totp_code},
        headers={"X-CSRFToken": csrf},
    )
    assert res_totp_confirm.status_code == 200
    assert res_totp_confirm.get_json()["setup_complete"] is False

    res_rec_set = client.post(
        "/api/auth/setup/recovery-email",
        json={"email": email, "recovery_email": recovery},
        headers={"X-CSRFToken": csrf},
    )
    assert res_rec_set.status_code == 200

    rec_code = _last_outbox_code(app, "verify_recovery_email")

    res_rec_verify = client.post(
        "/api/auth/setup/verify-recovery-email",
        json={"email": email, "code": rec_code},
        headers={"X-CSRFToken": csrf},
    )
    assert res_rec_verify.status_code == 200
    assert res_rec_verify.get_json()["setup_complete"] is True

    return secret


def test_full_first_admin_onboarding_and_prevent_second_admin(app, client):
    status_before = client.get("/api/auth/setup/status").get_json()
    assert status_before["has_admin"] is False
    assert status_before["next_step"] == "register"

    secret = _complete_full_onboarding(app, client)

    status_after = client.get("/api/auth/setup/status").get_json()
    assert status_after["has_admin"] is True
    assert status_after["setup_complete"] is True

    # Prevent registering a second administrator.
    csrf = get_csrf_token(client)
    second = client.post(
        "/api/auth/setup/register",
        json={
            "email": "second@example.com",
            "password": "AnotherPassword!1",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert second.status_code == 409

    # Login now works with primary email + password + TOTP.
    login_res = client.post(
        "/api/auth/login",
        json={
            "email": "admin@example.com",
            "password": "StrongPassword!1",
            "totp_code": pyotp.TOTP(secret).now(),
        },
        headers={"X-CSRFToken": csrf},
    )
    assert login_res.status_code == 200
    assert client.get("/api/auth/me").status_code == 200


def test_interrupted_setup_resumes_without_duplicate_admin(app, client):
    csrf = get_csrf_token(client)

    register = client.post(
        "/api/auth/setup/register",
        json={
            "email": "admin@example.com",
            "password": "StrongPassword!1",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert register.status_code == 201

    # Registration clears the previous session, so obtain a fresh CSRF token.
    csrf = get_csrf_token(client)

    # Interrupted: different email cannot hijack setup.
    hijack = client.post(
        "/api/auth/setup/register",
        json={
            "email": "other@example.com",
            "password": "StrongPassword!1",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert hijack.status_code == 409

    # Same admin resumes cleanly without creating a second User row.
    resume = client.post(
        "/api/auth/setup/register",
        json={
            "email": "admin@example.com",
            "password": "StrongPassword!1",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert resume.status_code == 200

    with app.app_context():
        assert User.query.count() == 1



def test_already_verified_email_does_not_grant_onboarding_session(app, client):
    # Browser A registers the administrator.
    csrf_a = get_csrf_token(client)

    register = client.post(
        "/api/auth/setup/register",
        json={
            "email": "admin@example.com",
            "password": "StrongPassword!1",
        },
        headers={"X-CSRFToken": csrf_a},
    )
    assert register.status_code == 201

    # Simulate a database record whose primary email is already verified.
    with app.app_context():
        user = User.query.filter_by(email="admin@example.com").first()
        assert user is not None
        user.email_verified_at = datetime.now(timezone.utc)
        db.session.commit()

    # Browser B has no onboarding session.
    attacker = app.test_client()
    csrf_b = get_csrf_token(attacker)

    # A verified email must not allow another client to establish a session.
    response = attacker.post(
        "/api/auth/setup/verify-primary-email",
        json={"code": "123456"},
        headers={"X-CSRFToken": csrf_b},
    )

    assert response.status_code == 401

    # Setup status must not disclose the administrator's email to Browser B.
    status = attacker.get("/api/auth/setup/status").get_json()

    assert status["has_admin"] is True
    assert "email" not in status

    # The original onboarding session remains valid.
    csrf_a = get_csrf_token(client)
    totp_init = client.post(
        "/api/auth/setup/totp/init",
        json={},
        headers={"X-CSRFToken": csrf_a},
    )

    assert totp_init.status_code == 200


def test_registration_rate_limit_per_ip_and_email(client):
    payload = {
        "email": "admin@example.com",
        "password": "StrongPassword!1",
    }

    # The first five requests should be permitted.
    for attempt in range(5):
        csrf = get_csrf_token(client)

        response = client.post(
            "/api/auth/setup/register",
            json=payload,
            headers={"X-CSRFToken": csrf},
        )

        assert response.status_code in (200, 201), (
            f"Registration attempt {attempt + 1} unexpectedly failed: "
            f"{response.get_json()}"
        )

    # The sixth request exceeds the 5-per-15-minute limit.
    csrf = get_csrf_token(client)

    blocked = client.post(
        "/api/auth/setup/register",
        json=payload,
        headers={"X-CSRFToken": csrf},
    )

    assert blocked.status_code == 429


def test_totp_confirmation_rate_limit(app, client):
    csrf = get_csrf_token(client)

    # Register the administrator.
    register = client.post(
        "/api/auth/setup/register",
        json={
            "email": "admin@example.com",
            "password": "StrongPassword!1",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert register.status_code == 201

    csrf = get_csrf_token(client)

    # Verify the primary email.
    primary_code = _last_outbox_code(app, "verify_primary_email")

    verification = client.post(
        "/api/auth/setup/verify-primary-email",
        json={"code": primary_code},
        headers={"X-CSRFToken": csrf},
    )
    assert verification.status_code == 200

    # Initialise TOTP.
    init = client.post(
        "/api/auth/setup/totp/init",
        json={},
        headers={"X-CSRFToken": csrf},
    )
    assert init.status_code == 200

    # Five invalid confirmation attempts are allowed.
    for attempt in range(5):
        response = client.post(
            "/api/auth/setup/totp/confirm",
            json={"totp_code": "not-a-valid-code"},
            headers={"X-CSRFToken": csrf},
        )

        assert response.status_code == 400, (
            f"Unexpected response on attempt {attempt + 1}: "
            f"{response.get_json()}"
        )

    # The sixth attempt must be rate-limited.
    blocked = client.post(
        "/api/auth/setup/totp/confirm",
        json={"totp_code": "not-a-valid-code"},
        headers={"X-CSRFToken": csrf},
    )

    assert blocked.status_code == 429


def test_account_recovery_requires_fresh_csrf_token(app, client, admin_factory):
    user, _ = admin_factory(
        email="admin@example.com",
        password="OldPassword!1",
        recovery_email="recovery@example.com",
        recovery_verified=True,
    )

    # Capture the CSRF token before recovery.
    old_csrf = get_csrf_token(client)

    # Request recovery.
    request = client.post(
        "/api/auth/recovery/request",
        json={
            "email": user.email,
            "recovery_email": "recovery@example.com",
        },
        headers={"X-CSRFToken": old_csrf},
    )
    assert request.status_code == 200

    recovery_code = _last_outbox_code(app, "account_recovery")

    # Complete recovery.
    recovery = client.post(
        "/api/auth/recovery/verify",
        json={
            "email": user.email,
            "recovery_email": "recovery@example.com",
            "code": recovery_code,
            "new_password": "NewStrongPassword!2",
        },
        headers={"X-CSRFToken": old_csrf},
    )
    assert recovery.status_code == 200

    # Recovery terminates the old session.
    # The previous CSRF token must no longer work.
    stale_request = client.post(
        "/api/auth/setup/totp/init",
        json={},
        headers={"X-CSRFToken": old_csrf},
    )
    assert stale_request.status_code == 400

    # Obtain a token for the new onboarding session.
    new_csrf = get_csrf_token(client)

    fresh_request = client.post(
        "/api/auth/setup/totp/init",
        json={},
        headers={"X-CSRFToken": new_csrf},
    )

    assert fresh_request.status_code == 200

def test_verification_code_expiry_reuse_attempt_limit_and_resend(app, client):
    csrf = get_csrf_token(client)

    register = client.post(
        "/api/auth/setup/register",
        json={
            "email": "admin@example.com",
            "password": "StrongPassword!1",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert register.status_code == 201

    # Registration clears the previous session, so obtain a fresh CSRF token.
    csrf = get_csrf_token(client)

    first_code = _last_outbox_code(app, "verify_primary_email")

    # Resend invalidates first_code.
    resend_res = client.post(
        "/api/auth/setup/resend-code",
        json={
            "email": "admin@example.com",
            "purpose": "verify_primary_email",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert resend_res.status_code == 200

    second_code = _last_outbox_code(app, "verify_primary_email")
    assert first_code != second_code

    old_attempt = client.post(
        "/api/auth/setup/verify-primary-email",
        json={"email": "admin@example.com", "code": first_code},
        headers={"X-CSRFToken": csrf},
    )
    assert old_attempt.status_code == 400

    # Four more wrong attempts (after old_attempt above) reach five total
    # and lock out second_code.
    wrong = "000000" if second_code != "000000" else "999999"

    for idx in range(4):
        r = client.post(
            "/api/auth/setup/verify-primary-email",
            json={"email": "admin@example.com", "code": wrong},
            headers={"X-CSRFToken": csrf},
        )
        assert r.status_code == (429 if idx == 3 else 400)

    # Even the real second_code is now locked out.
    locked = client.post(
        "/api/auth/setup/verify-primary-email",
        json={"email": "admin@example.com", "code": second_code},
        headers={"X-CSRFToken": csrf},
    )
    assert locked.status_code == 400

    # Resend again, expire it in DB, and verify expiry rejection.
    client.post(
        "/api/auth/setup/resend-code",
        json={
            "email": "admin@example.com",
            "purpose": "verify_primary_email",
        },
        headers={"X-CSRFToken": csrf},
    )

    third_code = _last_outbox_code(app, "verify_primary_email")

    with app.app_context():
        latest = EmailVerificationCode.query.filter_by(
            consumed_at=None
        ).first()
        latest.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.session.commit()

    expired = client.post(
        "/api/auth/setup/verify-primary-email",
        json={"email": "admin@example.com", "code": third_code},
        headers={"X-CSRFToken": csrf},
    )
    assert expired.status_code == 400
    assert "expired" in expired.get_json()["error"].lower()

    # Resend rate limit: fourth resend within 15 minutes hits 429.
    # We already did two resends above.
    assert (
        client.post(
            "/api/auth/setup/resend-code",
            json={
                "email": "admin@example.com",
                "purpose": "verify_primary_email",
            },
            headers={"X-CSRFToken": csrf},
        ).status_code
        == 200
    )

    rate_limited = client.post(
        "/api/auth/setup/resend-code",
        json={
            "email": "admin@example.com",
            "purpose": "verify_primary_email",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert rate_limited.status_code == 429


def test_login_rate_limiting_per_account_and_ip(client, admin_factory):
    user, raw_secret = admin_factory()
    csrf = get_csrf_token(client)
    code = pyotp.TOTP(raw_secret).now()

    for _ in range(5):
        r = client.post(
            "/api/auth/login",
            json={
                "email": user.email,
                "password": "WrongPassword",
                "totp_code": code,
            },
            headers={"X-CSRFToken": csrf},
        )
        assert r.status_code == 401

    # Sixth attempt for same IP + email returns 429.
    blocked = client.post(
        "/api/auth/login",
        json={
            "email": user.email,
            "password": "StrongPass!123",
            "totp_code": code,
        },
        headers={"X-CSRFToken": csrf},
    )
    assert blocked.status_code == 429

    # Non-existent email also hits the same 5/15m limit without revealing existence.
    for _ in range(5):
        r = client.post(
            "/api/auth/login",
            json={
                "email": "unknown@example.com",
                "password": "x",
                "totp_code": code,
            },
            headers={"X-CSRFToken": csrf},
        )
        assert r.status_code == 401

    assert (
        client.post(
            "/api/auth/login",
            json={
                "email": "unknown@example.com",
                "password": "x",
                "totp_code": code,
            },
            headers={"X-CSRFToken": csrf},
        ).status_code
        == 429
    )


def test_recovery_rate_limiting_and_unverified_recovery_rejected(
    app, client, admin_factory
):
    user, _ = admin_factory(
        recovery_email="unverified@example.com",
        recovery_verified=False,
    )
    csrf = get_csrf_token(client)

    # Generic 200 response even when recovery email is unverified (no disclosure).
    for _ in range(3):
        res = client.post(
            "/api/auth/recovery/request",
            json={
                "email": user.email,
                "recovery_email": "unverified@example.com",
            },
            headers={"X-CSRFToken": csrf},
        )
        assert res.status_code == 200

    # No code was actually dispatched for unverified recovery email.
    assert app.extensions.get("email_outbox", []) == []

    # Fourth request hits 429.
    limited = client.post(
        "/api/auth/recovery/request",
        json={
            "email": user.email,
            "recovery_email": "unverified@example.com",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert limited.status_code == 429


def test_account_recovery_resets_totp_invalidates_old_sessions_and_requires_reenrolment(
    app, client, admin_factory
):
    user, old_secret = admin_factory(
        email="admin@example.com",
        password="OldPassword!1",
        recovery_email="recovery@example.com",
        recovery_verified=True,
    )

    # Simulate an existing authenticated session in a second browser client.
    old_browser = app.test_client()
    old_csrf = get_csrf_token(old_browser)

    assert (
        old_browser.post(
            "/api/auth/login",
            json={
                "email": user.email,
                "password": "OldPassword!1",
                "totp_code": pyotp.TOTP(old_secret).now(),
            },
            headers={"X-CSRFToken": old_csrf},
        ).status_code
        == 200
    )
    assert old_browser.get("/api/auth/me").status_code == 200

    # Request recovery.
    csrf = get_csrf_token(client)
    req_res = client.post(
        "/api/auth/recovery/request",
        json={
            "email": user.email,
            "recovery_email": "recovery@example.com",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert req_res.status_code == 200

    rec_code = _last_outbox_code(app, "account_recovery")

    # Complete recovery.
    verify_res = client.post(
        "/api/auth/recovery/verify",
        json={
            "email": user.email,
            "recovery_email": "recovery@example.com",
            "code": rec_code,
            "new_password": "NewStrongPassword!2",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert verify_res.status_code == 200
    assert verify_res.get_json()["next_step"] == "setup_totp"

    # Primary email notification sent.
    outbox = app.extensions.get("email_outbox", [])
    assert any(
        item.get("type") == "recovery_notification"
        and item.get("to_email") == user.email
        for item in outbox
    )

    # Recovery code cannot be reused.
    reuse_res = client.post(
        "/api/auth/recovery/verify",
        json={
            "email": user.email,
            "recovery_email": "recovery@example.com",
            "code": rec_code,
            "new_password": "NewStrongPassword!3",
        },
        headers={"X-CSRFToken": csrf},
    )
    assert reuse_res.status_code == 400

    # Old session is immediately invalidated.
    assert old_browser.get("/api/auth/me").status_code == 401

    # Login blocked until TOTP re-enrolment is complete.
    blocked_login = client.post(
        "/api/auth/login",
        json={
            "email": user.email,
            "password": "NewStrongPassword!2",
            "totp_code": pyotp.TOTP(old_secret).now(),
        },
        headers={"X-CSRFToken": get_csrf_token(client)},
    )
    assert blocked_login.status_code == 403

    # Re-enrol TOTP.
    csrf_reenrol = get_csrf_token(client)
    totp_init = client.post(
        "/api/auth/setup/totp/init",
        json={"email": user.email},
        headers={"X-CSRFToken": csrf_reenrol},
    )
    assert totp_init.status_code == 200

    new_secret = _extract_secret_from_uri(
        totp_init.get_json()["provisioning_uri"]
    )
    assert new_secret != old_secret

    totp_confirm = client.post(
        "/api/auth/setup/totp/confirm",
        json={
            "email": user.email,
            "totp_code": pyotp.TOTP(new_secret).now(),
        },
        headers={"X-CSRFToken": csrf_reenrol},
    )
    assert totp_confirm.status_code == 200
    assert totp_confirm.get_json()["setup_complete"] is True

    # Old session STILL cannot access protected endpoints even after re-enrolment.
    assert old_browser.get("/api/auth/me").status_code == 401

    # New password + new TOTP succeeds.
    final_login = client.post(
        "/api/auth/login",
        json={
            "email": user.email,
            "password": "NewStrongPassword!2",
            "totp_code": pyotp.TOTP(new_secret).now(),
        },
        headers={"X-CSRFToken": get_csrf_token(client)},
    )
    assert final_login.status_code == 200


def test_csrf_enforced_on_onboarding_and_recovery_state_changing_routes(client):
    endpoints_and_payloads = [
        (
            "/api/auth/setup/register",
            {"email": "a@example.com", "password": "StrongPassword!1"},
        ),
        (
            "/api/auth/setup/verify-primary-email",
            {"email": "a@example.com", "code": "123456"},
        ),
        (
            "/api/auth/setup/totp/init",
            {"email": "a@example.com"},
        ),
        (
            "/api/auth/setup/totp/confirm",
            {"email": "a@example.com", "totp_code": "123456"},
        ),
        (
            "/api/auth/setup/recovery-email",
            {"email": "a@example.com", "recovery_email": "b@example.com"},
        ),
        (
            "/api/auth/setup/verify-recovery-email",
            {"email": "a@example.com", "code": "123456"},
        ),
        (
            "/api/auth/setup/resend-code",
            {"email": "a@example.com", "purpose": "verify_primary_email"},
        ),
        (
            "/api/auth/recovery/request",
            {"email": "a@example.com", "recovery_email": "b@example.com"},
        ),
        (
            "/api/auth/recovery/verify",
            {
                "email": "a@example.com",
                "recovery_email": "b@example.com",
                "code": "123456",
                "new_password": "StrongPassword!1",
            },
        ),
    ]

    for path, payload in endpoints_and_payloads:
        res = client.post(path, json=payload)
        assert res.status_code == 400, (
            f"Expected CSRF 400 for {path}, got {res.status_code}"
        )
        assert "csrf" in res.get_json()["error"].lower()
