import argparse
import sys
from collections.abc import Callable, Sequence
from getpass import getpass
from pathlib import Path
from typing import TextIO, get_args

from pydantic import BaseModel, ValidationError

from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import AppError
from app.core.storage import FileStorage
from app.demo.documents import write_samples
from app.modules.ai.public import AllProvidersFailedError, LLMRequest, LLMTask, build_gateway
from app.modules.auth.public import AuthService, StaffUserCreate
from app.modules.auth.schemas import StaffRole
from app.modules.reports.public import (
    build_excel_template,
    build_history_template,
    build_inventory_template,
    build_memorandum_template,
    build_presentation_template,
    build_protocol_template,
)
from app.modules.scoring.public import MIN_ROC_AUC, train_and_register
from app.modules.users.public import Expertise
from app.seed import seed
from app.wiring import connect_modules


def _read_password(stdin: TextIO, *, from_stdin: bool) -> str | None:
    if from_stdin:
        return stdin.readline().rstrip("\n")
    password = getpass("Password: ")
    if password != getpass("Repeat password: "):
        return None
    return password


def _create_user(args: argparse.Namespace, stdin: TextIO, stdout: TextIO) -> int:
    password = _read_password(stdin, from_stdin=args.password_stdin)
    if password is None:
        stdout.write("Passwords do not match\n")
        return 1
    try:
        data = StaffUserCreate(
            email=args.email,
            password=password,
            full_name=args.full_name,
            role=args.role,
            expertise=args.expertise,
            locale=args.locale,
        )
    except ValidationError as error:
        for problem in error.errors():
            stdout.write(f"{'.'.join(map(str, problem['loc']))}: {problem['msg']}\n")
        return 1

    database = Database.from_url(get_settings().database_url)
    try:
        with database.session_factory() as session:
            user = AuthService(session, get_settings()).create_staff_user(data)
    except AppError as error:
        stdout.write(f"{error.code}\n")
        return 1
    finally:
        database.engine.dispose()

    stdout.write(f"Created {user.role} {user.email} ({user.id})\n")
    return 0


def _seed(stdout: TextIO) -> int:
    settings = get_settings()
    if settings.demo_user_password is None:
        stdout.write("DEMO_USER_PASSWORD is not set\n")
        return 1
    connect_modules()
    database = Database.from_url(settings.database_url)
    try:
        with database.session_factory() as session:
            report = seed(
                session,
                AuthService(session, settings),
                settings.demo_user_password.get_secret_value(),
                FileStorage(settings.storage_dir),
            )
    finally:
        database.engine.dispose()
    stdout.write(
        f"Added {report.users} users, {report.companies} companies, "
        f"{report.applications} applications\n"
    )
    return 0


def _build_demo_documents(args: argparse.Namespace, stdout: TextIO) -> int:
    for path in write_samples(Path(args.output)):
        stdout.write(f"{path}\n")
    return 0


class LlmCheck(BaseModel):
    answer: str


def _llm_check(stdout: TextIO) -> int:
    settings = get_settings()
    database = Database.from_url(settings.database_url)
    request = LLMRequest(
        task=LLMTask.ASSISTANT,
        prompt_version="check-v1",
        system="You check that the AKDF Invest gateway works. Reply with JSON only.",
        user='Return a JSON object {"answer": "ok"}.',
        max_output_tokens=100,
        use_cache=False,
    )
    try:
        result = build_gateway(settings, database.session_factory).complete(request, LlmCheck)
    except AllProvidersFailedError:
        stdout.write("No provider answered. Check LLM_MODE, the keys in .env and llm.toml\n")
        return 1
    finally:
        database.engine.dispose()
    stdout.write(f"{result.provider}/{result.model}: {result.data.answer}\n")
    return 0


def _train_risk_model(args: argparse.Namespace, stdout: TextIO) -> int:
    settings = get_settings()
    database = Database.from_url(settings.database_url)
    try:
        with database.session_factory() as session:
            run = train_and_register(session, settings.models_dir, args.rows, args.seed)
            version, active = run.model.version, run.model.is_active
    finally:
        database.engine.dispose()
    metrics, baseline = run.result.metrics, run.result.baseline
    stdout.write(
        f"{version}: ROC-AUC {metrics.roc_auc:.3f}, PR-AUC {metrics.pr_auc:.3f}, "
        f"Brier {metrics.brier:.3f}\n"
        f"baseline: ROC-AUC {baseline.roc_auc:.3f}, PR-AUC {baseline.pr_auc:.3f}, "
        f"Brier {baseline.brier:.3f}\n"
        f"card: {run.card_path}\n"
    )
    if not active:
        stdout.write(f"ROC-AUC is below {MIN_ROC_AUC}, the model is not active\n")
        return 1
    stdout.write(f"{version} is active\n")
    return 0


def _build_report_templates(args: argparse.Namespace, stdout: TextIO) -> int:
    output = Path(args.output)
    build_excel_template(output / "export.xlsx")
    build_memorandum_template(output / "memorandum.docx")
    build_presentation_template(output / "presentation.pptx")
    build_protocol_template(output / "board_protocol.docx")
    build_inventory_template(output / "inventory.docx")
    build_history_template(output / "history.docx")
    stdout.write(f"Report templates written to {output}\n")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    commands = parser.add_subparsers(dest="command", required=True)

    create_user = commands.add_parser("create-user", help="create a fund staff user")
    create_user.add_argument("--email", required=True)
    create_user.add_argument("--full-name", required=True)
    create_user.add_argument("--role", required=True, choices=get_args(StaffRole))
    create_user.add_argument("--expertise", choices=[item.value for item in Expertise])
    create_user.add_argument("--locale", default="ru", choices=["ru", "ky", "en"])
    create_user.add_argument("--password-stdin", action="store_true")
    commands.add_parser("seed", help="fill the database with synthetic demo data")
    build_documents = commands.add_parser(
        "build-demo-documents", help="write the synthetic demo documents to a folder"
    )
    build_documents.add_argument("--output", default="demo/build")
    commands.add_parser("llm-check", help="send a test request through the llm gateway")
    templates = commands.add_parser("build-report-templates", help="write default report templates")
    templates.add_argument("--output", default="templates/default")
    training = commands.add_parser("train-risk-model", help="train and activate the risk model")
    training.add_argument("--rows", type=int, default=5000)
    training.add_argument("--seed", type=int, default=42)
    return parser


def main(
    argv: Sequence[str] | None = None, stdin: TextIO = sys.stdin, stdout: TextIO = sys.stdout
) -> int:
    args = build_parser().parse_args(argv)
    commands: dict[str, Callable[[], int]] = {
        "create-user": lambda: _create_user(args, stdin, stdout),
        "seed": lambda: _seed(stdout),
        "build-demo-documents": lambda: _build_demo_documents(args, stdout),
        "llm-check": lambda: _llm_check(stdout),
        "build-report-templates": lambda: _build_report_templates(args, stdout),
        "train-risk-model": lambda: _train_risk_model(args, stdout),
    }
    command = commands.get(str(args.command))
    return command() if command else 1


if __name__ == "__main__":
    raise SystemExit(main())
