from datetime import UTC, datetime, timedelta
from uuid import uuid4

import jwt
import pytest

from app.core import clock
from app.core.config import Settings
from app.core.security import (
    JWT_ALGORITHM,
    create_access_token,
    decode_access_token,
    hash_opaque_token,
    hash_password,
    new_opaque_token,
    password_needs_rehash,
    verify_password,
)

NOW = datetime(2026, 12, 12, 9, 0, tzinfo=UTC)


@pytest.fixture
def frozen_clock(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(clock, "utc_now", lambda: NOW)


def test_password_hash_uses_argon2id_and_verifies() -> None:
    password_hash = hash_password("correct horse battery")

    assert password_hash.startswith("$argon2id$")
    assert verify_password(password_hash, "correct horse battery")
    assert not verify_password(password_hash, "wrong password")
    assert not password_needs_rehash(password_hash)


def test_broken_hash_does_not_verify() -> None:
    assert not verify_password("not-a-hash", "anything")


@pytest.mark.usefixtures("frozen_clock")
def test_access_token_round_trip(settings: Settings) -> None:
    user_id = uuid4()
    organization_id = uuid4()

    token = create_access_token(
        user_id=user_id, role="applicant", organization_id=organization_id, settings=settings
    )
    claims = decode_access_token(token, settings)

    assert claims is not None
    assert claims.sub == user_id
    assert claims.role == "applicant"
    assert claims.org == organization_id
    assert claims.exp - claims.iat == 15 * 60


def test_access_token_expires(settings: Settings, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(clock, "utc_now", lambda: NOW)
    token = create_access_token(
        user_id=uuid4(), role="analyst", organization_id=None, settings=settings
    )

    monkeypatch.setattr(clock, "utc_now", lambda: NOW + timedelta(minutes=14, seconds=59))
    assert decode_access_token(token, settings) is not None

    monkeypatch.setattr(clock, "utc_now", lambda: NOW + timedelta(minutes=15))
    assert decode_access_token(token, settings) is None


@pytest.mark.usefixtures("frozen_clock")
def test_access_token_signed_with_another_key_is_rejected(settings: Settings) -> None:
    other = settings.model_copy(update={"secret_key": None, "app_env": "development"})
    token = create_access_token(user_id=uuid4(), role="board", organization_id=None, settings=other)

    assert decode_access_token(token, settings) is None


@pytest.mark.usefixtures("frozen_clock")
def test_access_token_with_missing_claims_is_rejected(settings: Settings) -> None:
    token = jwt.encode(
        {"sub": str(uuid4()), "exp": int(NOW.timestamp()) + 60},
        settings.signing_key(),
        algorithm=JWT_ALGORITHM,
    )

    assert decode_access_token(token, settings) is None


def test_garbage_access_token_is_rejected(settings: Settings) -> None:
    assert decode_access_token("not.a.token", settings) is None


def test_opaque_tokens_are_random_and_hashed_deterministically() -> None:
    first, second = new_opaque_token(), new_opaque_token()

    assert first != second
    assert hash_opaque_token(first) == hash_opaque_token(first)
    assert len(hash_opaque_token(first)) == 64
