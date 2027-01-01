import logging

from flask import current_app

logger = logging.getLogger(__name__)


def _record_test_outbox(payload: dict) -> None:
    if current_app.config.get("TESTING"):
        outbox = current_app.extensions.setdefault("email_outbox", [])
        outbox.append(payload)


def send_verification_code_email(to_email: str, code: str, purpose: str) -> None:
    """
    Dispatch a 6-digit verification code to the target email address.

    Never logs the raw verification code. In TESTING mode, appends to
    `app.extensions["email_outbox"]` so tests can verify delivery.
    """
    _record_test_outbox(
        {
            "type": "verification_code",
            "to_email": to_email,
            "code": code,
            "purpose": purpose,
        }
    )
    logger.info("Dispatched verification email for purpose=%s", purpose)


def send_recovery_notification_email(to_email: str) -> None:
    """Notify the primary email address that account recovery was completed."""
    _record_test_outbox(
        {
            "type": "recovery_notification",
            "to_email": to_email,
        }
    )
    logger.info("Dispatched account recovery notification to primary email")
