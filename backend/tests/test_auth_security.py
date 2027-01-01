from datetime import datetime, timedelta, timezone

import pyotp

from app.services.auth_service import LAST_ACTIVITY_AT_KEY, SESSION_CREATED_AT_KEY
from app.services.totp_service import decrypt_totp_secret
from tests.conftest import get_csrf_token


def _login(client, email: str, password: str, totp_code: str | None = None, csrf: str | None = None):
    headers = {}
    if csrf is not None:
        headers["X-CSRFToken"] = csrf
    payload = {"email": email, "password": password}
    if totp_code is not None:
        payload["totp_code"] = totp_code
    return client.post("/api/auth/login", json=payload, headers=headers)


def test_totp_secret_encrypted_at_rest_and_never_exposed(app, client, admin_factory):
    user, raw_secret = admin_factory()
    assert user.totp_secret != raw_secret
    assert decrypt_totp_secret(user.totp_secret) == raw_secret

    csrf = get_csrf_token(client)
    code = pyotp.TOTP(raw_secret).now()
    res = _login(client, user.email, "StrongPass!123", code, csrf=csrf)
    assert res.status_code == 200
    assert raw_secret not in res.get_data(as_text=True)
    assert user.totp_secret not in res.get_data(as_text=True)


def test_login_success_normalizes_email_and_sets_secure_session(app, client, admin_factory):
    _user, raw_secret = admin_factory(email="admin@example.com")
    csrf = get_csrf_token(client)
    code = pyotp.TOTP(raw_secret).now()

    res = _login(client, "  ADMIN@Example.COM ", "StrongPass!123", code, csrf=csrf)
    assert res.status_code == 200
    body = res.get_json()
    assert body["user"]["email"] == "admin@example.com"
    assert body["session"]["authMode"] == "backend"

    # Cookie security headers
    set_cookie = res.headers.get("Set-Cookie", "")
    assert "HttpOnly" in set_cookie
    assert "SameSite=Lax" in set_cookie

    # Session timestamps stored, TOTP code never stored in session
    with client.session_transaction() as sess:
        assert SESSION_CREATED_AT_KEY in sess
        assert LAST_ACTIVITY_AT_KEY in sess
        assert code not in str(dict(sess))


def test_login_incorrect_password_and_unknown_email_same_error(client, admin_factory):
    _, raw_secret = admin_factory(email="admin@example.com")
    csrf = get_csrf_token(client)
    code = pyotp.TOTP(raw_secret).now()

    bad_pass = _login(client, "admin@example.com", "WrongPassword", code, csrf=csrf)
    unknown_email = _login(client, "nobody@example.com", "StrongPass!123", code, csrf=csrf)

    assert bad_pass.status_code == 401
    assert unknown_email.status_code == 401
    assert bad_pass.get_json()["error"] == unknown_email.get_json()["error"]


def test_login_missing_or_malformed_totp_rejected(client, admin_factory):
    user, _ = admin_factory()
    csrf = get_csrf_token(client)

    missing = _login(client, user.email, "StrongPass!123", totp_code=None, csrf=csrf)
    assert missing.status_code == 400

    malformed = _login(client, user.email, "StrongPass!123", totp_code="12ab56", csrf=csrf)
    assert malformed.status_code == 400


def test_login_incorrect_totp_and_one_step_drift_tolerance(client, admin_factory):
    user, raw_secret = admin_factory()
    csrf = get_csrf_token(client)
    totp = pyotp.TOTP(raw_secret)

    # Wrong code
    wrong_code = "000000" if totp.now() != "000000" else "999999"
    bad_res = _login(client, user.email, "StrongPass!123", wrong_code, csrf=csrf)
    assert bad_res.status_code == 401

    # Previous 30s time-step (1 step drift) should succeed
    prev_code = totp.at(datetime.now(timezone.utc) - timedelta(seconds=30))
    ok_res = _login(client, user.email, "StrongPass!123", prev_code, csrf=csrf)
    assert ok_res.status_code == 200


def test_login_blocked_when_setup_incomplete(client, admin_factory):
    user, _ = admin_factory(
        email="pending@example.com",
        totp_enabled=False,
        setup_completed=False,
    )
    csrf = get_csrf_token(client)
    res = _login(client, user.email, "StrongPass!123", "123456", csrf=csrf)
    assert res.status_code == 403
    assert "incomplete" in res.get_json()["error"].lower()


def test_csrf_required_on_login_and_logout(client, admin_factory):
    user, raw_secret = admin_factory()
    code = pyotp.TOTP(raw_secret).now()

    # Login without CSRF token fails
    no_csrf_login = _login(client, user.email, "StrongPass!123", code, csrf=None)
    assert no_csrf_login.status_code == 400
    assert "csrf" in no_csrf_login.get_json()["error"].lower()

    # Login with CSRF token succeeds
    csrf = get_csrf_token(client)
    ok_login = _login(client, user.email, "StrongPass!123", code, csrf=csrf)
    assert ok_login.status_code == 200

    # Logout without CSRF token fails
    no_csrf_logout = client.post("/api/auth/logout")
    assert no_csrf_logout.status_code == 400


def test_logout_terminates_session_and_blocks_protected_endpoint(client, admin_factory):
    user, raw_secret = admin_factory()
    csrf = get_csrf_token(client)
    code = pyotp.TOTP(raw_secret).now()
    assert _login(client, user.email, "StrongPass!123", code, csrf=csrf).status_code == 200

    # Protected endpoint accessible before logout
    assert client.get("/api/auth/me").status_code == 200

    # Fetch fresh CSRF token for new session and logout
    csrf_after_login = get_csrf_token(client)
    logout_res = client.post("/api/auth/logout", headers={"X-CSRFToken": csrf_after_login})
    assert logout_res.status_code == 200

    # Protected endpoint blocked after logout
    assert client.get("/api/auth/me").status_code == 401


def test_idle_session_expiration_and_polling_does_not_extend_idle_timer(app, client, admin_factory):
    user, raw_secret = admin_factory()
    csrf = get_csrf_token(client)
    code = pyotp.TOTP(raw_secret).now()
    assert _login(client, user.email, "StrongPass!123", code, csrf=csrf).status_code == 200

    # Simulate 2h 50m idle
    near_idle = int((datetime.now(timezone.utc) - timedelta(hours=2, minutes=50)).timestamp())
    with client.session_transaction() as sess:
        sess[LAST_ACTIVITY_AT_KEY] = near_idle

    # Passive polling (/api/auth/me) must NOT refresh last_activity_at
    me_res = client.get("/api/auth/me")
    assert me_res.status_code == 200
    with client.session_transaction() as sess:
        assert sess[LAST_ACTIVITY_AT_KEY] == near_idle

    # Simulate > 3h idle
    expired_idle = int((datetime.now(timezone.utc) - timedelta(hours=3, seconds=5)).timestamp())
    with client.session_transaction() as sess:
        sess[LAST_ACTIVITY_AT_KEY] = expired_idle

    assert client.get("/api/auth/me").status_code == 401


def test_absolute_session_expiration_after_seven_days(client, admin_factory):
    user, raw_secret = admin_factory()
    csrf = get_csrf_token(client)
    code = pyotp.TOTP(raw_secret).now()
    assert _login(client, user.email, "StrongPass!123", code, csrf=csrf).status_code == 200

    # Even if last_activity_at is fresh (1 minute ago), > 7 days creation expires session
    now = datetime.now(timezone.utc)
    with client.session_transaction() as sess:
        sess[SESSION_CREATED_AT_KEY] = int((now - timedelta(days=7, seconds=10)).timestamp())
        sess[LAST_ACTIVITY_AT_KEY] = int((now - timedelta(minutes=1)).timestamp())

    assert client.get("/api/auth/me").status_code == 401
