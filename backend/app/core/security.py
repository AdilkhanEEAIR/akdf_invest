import hashlib
import secrets
from datetime import timedelta
from functools import cache
from uuid import UUID, uuid4

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from pydantic import BaseModel, ValidationError

from app.core import clock
from app.core.config import Settings

JWT_ALGORITHM = "HS256"

_password_hasher = PasswordHasher()


class AccessTokenClaims(BaseModel):
    sub: UUID
    role: str
    org: UUID | None
    iat: int
    exp: int
    jti: str
    enrol: bool = False


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _password_hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def password_needs_rehash(password_hash: str) -> bool:
    return _password_hasher.check_needs_rehash(password_hash)


@cache
def timing_equalizer_hash() -> str:
    return hash_password(secrets.token_urlsafe(16))


def create_access_token(
    *,
    user_id: UUID,
    role: str,
    organization_id: UUID | None,
    settings: Settings,
    enrol: bool = False,
) -> str:
    issued_at = clock.utc_now()
    expires_at = issued_at + timedelta(minutes=settings.access_token_ttl_minutes)
    claims = AccessTokenClaims(
        sub=user_id,
        role=role,
        org=organization_id,
        iat=int(issued_at.timestamp()),
        exp=int(expires_at.timestamp()),
        jti=uuid4().hex,
        enrol=enrol,
    )
    return jwt.encode(
        claims.model_dump(mode="json"), settings.signing_key(), algorithm=JWT_ALGORITHM
    )


def decode_access_token(token: str, settings: Settings) -> AccessTokenClaims | None:
    try:
        payload = jwt.decode(
            token,
            settings.signing_key(),
            algorithms=[JWT_ALGORITHM],
            options={"verify_exp": False, "verify_iat": False},
        )
        claims = AccessTokenClaims.model_validate(payload)
    except (jwt.InvalidTokenError, ValidationError):
        return None
    if claims.exp <= int(clock.utc_now().timestamp()):
        return None
    return claims


def new_opaque_token() -> str:
    return secrets.token_urlsafe(32)


def hash_opaque_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
