import io
from collections.abc import Iterator
from pathlib import Path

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
    monkeypatch.setenv("STORAGE_DIR", str(settings.storage_dir))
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


def test_seed_needs_a_demo_password(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DEMO_USER_PASSWORD", "")
    get_settings.cache_clear()

    assert run("seed") == (1, "DEMO_USER_PASSWORD is not set\n")


def test_seed_command_reports_what_it_added(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("DEMO_USER_PASSWORD", "demo-password-123")
    get_settings.cache_clear()

    assert run("seed") == (0, "Added 17 users, 7 companies, 15 applications\n")
    assert run("seed") == (0, "Added 0 users, 0 companies, 0 applications\n")


def test_build_demo_documents_writes_the_samples(tmp_path: Path) -> None:
    output_dir = tmp_path / "samples"
    code, output = run("build-demo-documents", "--output", str(output_dir))

    names = sorted(path.name for path in output_dir.iterdir())
    assert code == 0
    assert names == [
        "bank-statement-kgs.xlsx",
        "bank-statement.pdf",
        "bank-statement.xlsx",
        "entertainment-centre.pdf",
        "financial-model-weak.xlsx",
        "financial-model-with-errors.xlsx",
        "financial-model.xlsx",
        "fruit-processing.pdf",
        "scan-without-text.pdf",
        "small-hydro.pdf",
    ]
    assert output.count("\n") == 10


def test_llm_check_answers_through_the_stub(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_MODE", "stub")
    get_settings.cache_clear()

    code, output = run("llm-check")

    assert code == 0
    assert output.startswith("stub/stub: Это заготовленный ответ")


def test_llm_check_explains_a_missing_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_MODE", "live")
    for name in ("GEMINI", "GROQ", "OPENROUTER", "CEREBRAS", "MISTRAL"):
        monkeypatch.setenv(f"{name}_API_KEY", "")
    monkeypatch.setenv(
        "LLM_CONFIG_PATH", str(Path(__file__).resolve().parents[2] / "config" / "llm.toml")
    )
    get_settings.cache_clear()

    assert run("llm-check") == (
        1,
        "No provider answered. Check LLM_MODE, the keys in .env and llm.toml\n",
    )


def test_train_risk_model_prints_metrics(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setenv("MODELS_DIR", str(tmp_path / "models"))
    get_settings.cache_clear()

    code, output = run("train-risk-model", "--rows", "1000", "--seed", "42")

    assert code == 0
    assert output.startswith("risk-v1: ROC-AUC 0.")
    assert "baseline: ROC-AUC" in output
    assert output.endswith("risk-v1 is active\n")
    assert (tmp_path / "models" / "risk-v1.json").exists()


def test_backup_and_restore_commands(cli_database: Session, tmp_path: Path) -> None:
    create_board_member()
    cli_database.commit()

    code, output = run("backup", "--to", str(tmp_path / "copies"))
    assert code == 0, output
    archive = output.splitlines()[0]
    code, output = run("restore", "--from", archive, "--to", str(tmp_path / "back"))

    assert code == 0, output
    assert "/back/database.db" in output
    assert run("restore", "--from", archive, "--to", str(tmp_path / "back"))[0] == 1
