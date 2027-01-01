import pyotp
from cryptography.fernet import Fernet, InvalidToken
from flask import current_app

TOTP_DIGITS = 6
TOTP_INTERVAL_SECONDS = 30
TOTP_VALID_WINDOW = 1


def _get_fernet() -> Fernet:
    key = current_app.config.get("TOTP_ENCRYPTION_KEY")
    if not key:
        raise RuntimeError("TOTP_ENCRYPTION_KEY is not configured")
    raw_key = key.encode("utf-8") if isinstance(key, str) else key
    try:
        return Fernet(raw_key)
    except (ValueError, TypeError) as exc:
        raise RuntimeError("TOTP_ENCRYPTION_KEY is not a valid Fernet key") from exc


def generate_totp_secret() -> str:
    """Generate a new random base32 TOTP secret."""
    return pyotp.random_base32()


def build_totp_provisioning_uri(secret: str, email: str, issuer: str = "Mbogo Inventory") -> str:
    """Build an otpauth:// provisioning URI for Google Authenticator QR codes."""
    totp = pyotp.TOTP(secret, digits=TOTP_DIGITS, interval=TOTP_INTERVAL_SECONDS)
    return totp.provisioning_uri(name=email, issuer_name=issuer)


def encrypt_totp_secret(secret: str) -> str:
    """Encrypt a plaintext base32 TOTP secret for storage at rest."""
    if not secret:
        raise ValueError("TOTP secret must not be empty")
    token = _get_fernet().encrypt(secret.encode("utf-8"))
    return token.decode("utf-8")


def decrypt_totp_secret(encrypted_secret: str) -> str:
    """Decrypt an encrypted TOTP secret stored in the database."""
    if not encrypted_secret:
        raise ValueError("Encrypted TOTP secret must not be empty")
    try:
        plaintext = _get_fernet().decrypt(encrypted_secret.encode("utf-8"))
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt TOTP secret") from exc
    return plaintext.decode("utf-8")


def is_valid_totp_format(code: object) -> bool:
    """Return True if code is a 6-digit numeric string."""
    if not isinstance(code, str):
        return False
    stripped = code.strip()
    return len(stripped) == TOTP_DIGITS and stripped.isdigit()


def verify_totp_code(encrypted_secret: str, code: str) -> bool:
    """Verify a 6-digit TOTP code against an encrypted secret (30s interval, +/-1 step)."""
    if not is_valid_totp_format(code):
        return False
    try:
        secret = decrypt_totp_secret(encrypted_secret)
    except ValueError:
        return False

    totp = pyotp.TOTP(secret, digits=TOTP_DIGITS, interval=TOTP_INTERVAL_SECONDS)
    return totp.verify(code.strip(), valid_window=TOTP_VALID_WINDOW)
