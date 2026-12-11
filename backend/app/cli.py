import argparse
import sys
from collections.abc import Sequence
from getpass import getpass
from typing import TextIO, get_args

from pydantic import ValidationError

from app.core.config import get_settings
from app.core.db import Database
from app.core.errors import AppError
from app.modules.auth.public import AuthService, StaffUserCreate
from app.modules.auth.schemas import StaffRole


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


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    commands = parser.add_subparsers(dest="command", required=True)

    create_user = commands.add_parser("create-user", help="create a fund staff user")
    create_user.add_argument("--email", required=True)
    create_user.add_argument("--full-name", required=True)
    create_user.add_argument("--role", required=True, choices=get_args(StaffRole))
    create_user.add_argument("--locale", default="ru", choices=["ru", "ky", "en"])
    create_user.add_argument("--password-stdin", action="store_true")
    return parser


def main(
    argv: Sequence[str] | None = None, stdin: TextIO = sys.stdin, stdout: TextIO = sys.stdout
) -> int:
    args = build_parser().parse_args(argv)
    if args.command == "create-user":
        return _create_user(args, stdin, stdout)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
