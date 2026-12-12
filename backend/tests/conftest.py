from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.db import Database
from app.main import create_app
from app.wiring import connect_modules
from tests.db import migrate

BACKEND_DIR = Path(__file__).resolve().parents[1]
TEST_SECRET_KEY = "test-secret-key-for-signing-tokens-0123456789"


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(
        app_env="test",
        log_level="WARNING",
        log_format="json",
        database_url=f"sqlite:///{tmp_path / 'test.db'}",
        secret_key=SecretStr(TEST_SECRET_KEY),
        cookie_secure=False,
        allowed_origins="http://localhost:3000",
        storage_dir=tmp_path / "storage",
        models_dir=tmp_path / "models",
        templates_dir=BACKEND_DIR / "templates",
        worker_mode="off",
        llm_mode="stub",
        llm_config_path=BACKEND_DIR / "config" / "llm.toml",
        gemini_api_key=None,
        groq_api_key=None,
        openrouter_api_key=None,
        cerebras_api_key=None,
        mistral_api_key=None,
    )


@pytest.fixture
def app(settings: Settings, migrated_database: Database) -> FastAPI:
    migrated_database.engine.dispose()
    return create_app(settings)


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app, raise_server_exceptions=False) as test_client:
        yield test_client


@pytest.fixture
def migrated_database(settings: Settings) -> Iterator[Database]:
    migrate(settings.database_url)
    database = Database.from_url(settings.database_url)
    yield database
    database.engine.dispose()


@pytest.fixture
def db_session(migrated_database: Database) -> Iterator[Session]:
    with migrated_database.session_factory() as session:
        yield session


@pytest.fixture(autouse=True)
def connected_modules() -> None:
    connect_modules()
