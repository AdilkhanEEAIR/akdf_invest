import secrets
from datetime import timedelta
from functools import cache
from pathlib import Path
from typing import Literal, Self, cast

from fastapi import Request
from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_SECRET_KEY_LENGTH = 32
MailMode = Literal["off", "file", "smtp"]


@cache
def _development_signing_key() -> str:
    return secrets.token_urlsafe(48)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: Literal["development", "test", "production"] = "development"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    log_format: Literal["console", "json"] = "console"
    database_url: str = "sqlite:///./var/akdf.db"
    secret_key: SecretStr | None = None
    access_token_ttl_minutes: int = 15
    session_idle_minutes: int = 60
    cookie_secure: bool = True
    allowed_origins: str = "http://localhost:3000,http://localhost:8000"
    frontend_url: str = "http://localhost:3000"
    rate_limit_enabled: bool = True
    demo_user_password: SecretStr | None = None
    storage_dir: Path = Path("./var/storage")
    clamav_host: str = ""
    clamav_port: int = 3310
    models_dir: Path = Path("./var/models")
    templates_dir: Path = Path("./templates")
    worker_mode: Literal["embedded", "external", "off"] = "embedded"
    job_poll_interval_seconds: float = 2
    job_lock_timeout_seconds: int = 600
    llm_mode: Literal["stub", "live"] = "stub"
    llm_config_path: Path = Path("./config/llm.toml")
    llm_request_timeout_seconds: float = 60
    llm_cache_ttl_days: int = 30
    gemini_api_key: SecretStr | None = None
    groq_api_key: SecretStr | None = None
    openrouter_api_key: SecretStr | None = None
    cerebras_api_key: SecretStr | None = None
    mistral_api_key: SecretStr | None = None
    mail_mode: MailMode = "off"
    mail_from: str = "AKDF Invest <no-reply@akdf.example>"
    mail_dir: Path = Path("./var/mail")
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_user: str = ""
    smtp_password: SecretStr | None = None
    smtp_tls: Literal["none", "starttls", "ssl"] = "starttls"

    @property
    def refresh_token_ttl(self) -> timedelta:
        return timedelta(minutes=self.session_idle_minutes + self.access_token_ttl_minutes)

    @field_validator(
        "secret_key",
        "demo_user_password",
        "gemini_api_key",
        "groq_api_key",
        "openrouter_api_key",
        "cerebras_api_key",
        "mistral_api_key",
        "smtp_password",
        mode="before",
    )
    @classmethod
    def _empty_secret_is_missing(cls, value: object) -> object:
        return None if value == "" else value

    @field_validator("secret_key")
    @classmethod
    def _secret_is_long_enough(cls, value: SecretStr | None) -> SecretStr | None:
        if value is not None and len(value.get_secret_value()) < MIN_SECRET_KEY_LENGTH:
            msg = f"SECRET_KEY must be at least {MIN_SECRET_KEY_LENGTH} characters"
            raise ValueError(msg)
        return value

    @model_validator(mode="after")
    def _secret_required_outside_development(self) -> Self:
        if self.app_env != "development" and self.secret_key is None:
            msg = "SECRET_KEY is required outside development"
            raise ValueError(msg)
        return self

    def origins(self) -> frozenset[str]:
        return frozenset(
            origin.strip().rstrip("/")
            for origin in self.allowed_origins.split(",")
            if origin.strip()
        )

    def signing_key(self) -> str:
        if self.secret_key is None:
            return _development_signing_key()
        return self.secret_key.get_secret_value()


@cache
def get_settings() -> Settings:
    return Settings()


def get_app_settings(request: Request) -> Settings:
    return cast("Settings", request.app.state.settings)
