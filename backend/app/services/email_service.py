"""
Email delivery service for verification codes and recovery notifications.

Uses Gmail SMTP for live email delivery.

In TESTING mode, emails are recorded in app.extensions["email_outbox"]
instead of being sent through SMTP.
"""

import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr

from flask import current_app

logger = logging.getLogger(__name__)


class EmailDeliveryError(RuntimeError):
    """Raised when an email cannot be delivered."""


def _record_test_outbox(payload: dict) -> None:
    """Record outgoing emails for automated tests."""
    if current_app.config.get("TESTING"):
        outbox = current_app.extensions.setdefault("email_outbox", [])
        outbox.append(payload)


def _send_email(to_email: str, subject: str, body: str) -> None:
    """
    Send a plain-text email through the configured SMTP server.

    Uses STARTTLS when connecting to Gmail on port 587.
    Credentials are read from Flask configuration.
    """

    mail_server = current_app.config.get("MAIL_SERVER")
    mail_port = current_app.config.get("MAIL_PORT")
    mail_username = current_app.config.get("MAIL_USERNAME")
    mail_password = current_app.config.get("MAIL_PASSWORD")
    sender_email = current_app.config.get("MAIL_DEFAULT_SENDER")
    sender_name = current_app.config.get(
        "MAIL_DEFAULT_SENDER_NAME",
        "Inventory Management",
    )
    use_tls = current_app.config.get("MAIL_USE_TLS", True)

    # Ensure the required SMTP configuration exists.
    if not all(
        [mail_server, mail_port, mail_username, mail_password, sender_email]
    ):
        logger.error("SMTP configuration is incomplete.")
        raise EmailDeliveryError(
            "Email delivery is currently unavailable. Please try again later."
        )

    # Gmail SMTP should use an encrypted connection.
    if not use_tls:
        logger.error("SMTP TLS is disabled.")
        raise EmailDeliveryError(
            "Secure email delivery is not configured."
        )

    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = formataddr((sender_name, sender_email))
    message["To"] = to_email
    message.set_content(body)

    try:
        with smtplib.SMTP(
            mail_server,
            mail_port,
            timeout=20,
        ) as smtp:
            smtp.ehlo()

            smtp.starttls(context=ssl.create_default_context())
            smtp.ehlo()

            smtp.login(mail_username, mail_password)
            refused_recipients = smtp.send_message(message)

            if refused_recipients:
                raise smtplib.SMTPRecipientsRefused(refused_recipients)

        logger.info("Email accepted by SMTP server.")

    except (smtplib.SMTPException, OSError) as exc:
        # Do not log credentials, recipient addresses or email contents.
        logger.error(
            "SMTP email delivery failed (%s).",
            type(exc).__name__,
        )
        raise EmailDeliveryError(
            "We could not send the email. Please try again later."
        ) from None


def send_verification_code_email(
    to_email: str,
    code: str,
    purpose: str,
) -> None:
    """
    Send a six-digit verification code.

    In TESTING mode, records the email in the test outbox instead.
    """

    if current_app.config.get("TESTING"):
        _record_test_outbox(
            {
                "type": "verification_code",
                "to_email": to_email,
                "code": code,
                "purpose": purpose,
            }
        )
        return

    subjects = {
        "verify_primary_email": "Verify your email address",
        "verify_recovery_email": "Verify your recovery email address",
        "account_recovery": "Your account recovery code",
    }

    subject = subjects.get(
        purpose,
        "Your inventory account verification code",
    )

    body = (
        "Hello,\n\n"
        "You requested a verification code for your Inventory Management "
        "account.\n\n"
        f"Your verification code is: {code}\n\n"
        "This code expires in 10 minutes and can only be used once.\n\n"
        "If you did not request this code, you can safely ignore this email.\n\n"
        "Regards,\n"
        "Inventory Management"
    )

    _send_email(to_email, subject, body)


def send_recovery_notification_email(to_email: str) -> None:
    """
    Notify the primary email address that account recovery was completed.

    In TESTING mode, records the notification in the test outbox.
    """

    if current_app.config.get("TESTING"):
        _record_test_outbox(
            {
                "type": "recovery_notification",
                "to_email": to_email,
            }
        )
        return

    subject = "Inventory account recovery completed"

    body = (
        "Hello,\n\n"
        "Your Inventory Management account has successfully completed "
        "the account recovery process.\n\n"
        "If you initiated this recovery, no further action is required.\n\n"
        "If you did not initiate this recovery, please contact your "
        "system administrator immediately.\n\n"
        "Regards,\n"
        "Inventory Management"
    )

    _send_email(to_email, subject, body)