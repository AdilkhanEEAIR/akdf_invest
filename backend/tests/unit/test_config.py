import pytest
from pydantic import SecretStr, ValidationError

from app.core.config import Settings


def test_secret_key_is_required_outside_development() -> None:
    with pytest.raises(ValidationError, match="SECRET_KEY is required"):
        Settings(app_env="production", secret_key=None)


def test_short_secret_key_is_rejected() -> None:
    with pytest.raises(ValidationError, match="at least 32 characters"):
        Settings(secret_key=SecretStr("short"))


def test_empty_secret_key_means_missing() -> None:
    assert Settings.model_validate({"secret_key": ""}).secret_key is None


def test_development_without_secret_uses_a_stable_process_key() -> None:
    first = Settings(app_env="development", secret_key=None).signing_key()
    second = Settings(app_env="development", secret_key=None).signing_key()

    assert first == second
    assert len(first) >= 32
