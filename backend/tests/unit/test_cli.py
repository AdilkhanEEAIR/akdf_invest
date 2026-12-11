import io
from collections.abc import Iterator

import pytest
from sqlalchemy.orm import Session

from app.cli import main
from app.core.config import Settings, get_settings
from app.modules.users.repository import UserRepository


@pytest.fixture(autouse=True)
def cli_database(
    settings: Settings, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> Iterator[Session]:
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("DATABASE_URL", settings.database_url)
    assert settings.secret_key is not None
    monkeypatch.setenv("SECRET_KEY", settings.secret_key.get_secret_value())
    get_settings.cache_clear()
    yield db_session
    get_settings.cache_clear()


def run(*args: str, stdin: str = "") -> tuple[int, str]:
    output = io.StringIO()
    code = main(list(args), stdin=io.StringIO(stdin), stdout=output)
    return code, output.getvalue()


def create_board_member(password: str = "board-password-123") -> tuple[int, str]:
    return run(
        "create-user",
        "--email",
        "Board@Example.Test",
        "--full-name",
        "Член Правления",
        "--role",
        "board",
        "--password-stdin",
        stdin=f"{password}\n",
    )


def test_create_user_command_creates_a_staff_user(cli_database: Session) -> None:
    code, output = create_board_member()

    assert code == 0
    assert "Created board board@example.test" in output
    user = UserRepository(cli_database).get_by_email("board@example.test")
    assert user is not None
    assert user.role == "board"


def test_create_user_command_reports_a_duplicate() -> None:
    create_board_member()

    code, output = create_board_member()

    assert code == 1
    assert output.strip() == "resource.conflict"


def test_create_user_command_rejects_a_short_password() -> None:
    code, output = create_board_member(password="short")

    assert code == 1
    assert output.startswith("password:")
