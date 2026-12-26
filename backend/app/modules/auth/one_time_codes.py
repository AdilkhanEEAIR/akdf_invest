import base64
import hmac
import secrets
import struct
from datetime import datetime
from hashlib import sha1, sha256
from urllib.parse import quote, urlencode

ISSUER = "AKDF Invest"
SECRET_BYTES = 20
STEP_SECONDS = 30
DIGITS = 6
DRIFT_STEPS = 1
BACKUP_CODES = 10
BACKUP_LENGTH = 16
BACKUP_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"


def new_salt() -> str:
    return secrets.token_hex(32)


def app_secret(signing_key: str, salt: str) -> bytes:
    message = f"second-step:{salt}".encode()
    return hmac.new(signing_key.encode(), message, sha256).digest()[:SECRET_BYTES]


def secret_text(secret: bytes) -> str:
    return base64.b32encode(secret).decode()


def app_uri(secret: bytes, email: str) -> str:
    query = urlencode({"secret": secret_text(secret), "issuer": ISSUER}, quote_via=quote)
    return f"otpauth://totp/{quote(ISSUER)}:{quote(email)}?{query}"


def step_at(moment: datetime) -> int:
    return int(moment.timestamp()) // STEP_SECONDS


def code_for(secret: bytes, step: int) -> str:
    digest = hmac.new(secret, struct.pack(">Q", step), sha1).digest()
    offset = digest[-1] & 0x0F
    number = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(number % 10**DIGITS).zfill(DIGITS)


def matching_step(secret: bytes, code: str, moment: datetime) -> int | None:
    current = step_at(moment)
    found = None
    for step in range(current - DRIFT_STEPS, current + DRIFT_STEPS + 1):
        if hmac.compare_digest(code_for(secret, step).encode(), code.encode()):
            found = step
    return found


def clean_code(code: str) -> str:
    return "".join(symbol for symbol in code if symbol not in " -").upper()


def is_app_code(code: str) -> bool:
    return len(code) == DIGITS and code.isascii() and code.isdigit()


def new_backup_code() -> str:
    symbols = "".join(secrets.choice(BACKUP_ALPHABET) for _ in range(BACKUP_LENGTH))
    return "-".join(symbols[start : start + 4] for start in range(0, BACKUP_LENGTH, 4))
