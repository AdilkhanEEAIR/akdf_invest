import ast
from collections.abc import Iterator
from pathlib import Path

import pytest

import app

MODULES = Path(app.__file__).parent / "modules"
CALLS: dict[str, set[str]] = {
    "admin": {"ai", "applications", "audit", "documents", "rules", "users"},
    "ai": {"applications", "documents", "rules", "scoring", "users"},
    "applications": {"audit", "organizations", "rules", "users"},
    "assignments": {"applications", "audit", "rules", "users"},
    "assistant": {"ai", "audit", "organizations", "rules", "users"},
    "audit": set(),
    "auth": {"audit", "organizations", "rules", "users"},
    "calendar": {"applications", "audit", "portfolio", "rules", "users"},
    "contracts": {
        "applications",
        "audit",
        "documents",
        "organizations",
        "portfolio",
        "reports",
        "rules",
        "users",
    },
    "correspondence": {
        "applications",
        "assignments",
        "audit",
        "documents",
        "reports",
        "rules",
        "users",
    },
    "counterparties": {"applications", "audit", "users"},
    "documents": {"applications", "audit", "users"},
    "integrations": {"applications", "audit", "documents", "users"},
    "organizations": {"audit", "rules"},
    "partners": {"audit", "rules", "users"},
    "portfolio": {"applications", "audit", "documents", "rules", "users"},
    "reports": {
        "ai",
        "applications",
        "audit",
        "documents",
        "portfolio",
        "rules",
        "scoring",
        "users",
    },
    "rules": {"audit"},
    "scoring": {"applications", "rules", "users"},
    "users": {"audit"},
}
ONLY_IN_ROUTERS = "auth"


def imported(path: Path) -> Iterator[list[str]]:
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.ImportFrom) and node.module:
            names = [f"{node.module}.{alias.name}" for alias in node.names]
        elif isinstance(node, ast.Import):
            names = [alias.name for alias in node.names]
        else:
            continue
        for name in names:
            parts = name.split(".")
            if parts[:2] == ["app", "modules"] and len(parts) > 2:
                yield parts[2:]


def foreign(module: str) -> Iterator[tuple[str, list[str]]]:
    for path in sorted((MODULES / module).rglob("*.py")):
        for parts in imported(path):
            if parts[0] != module:
                yield path.relative_to(MODULES).as_posix(), parts


def modules() -> list[str]:
    return sorted(path.parent.name for path in MODULES.glob("*/__init__.py"))


def test_every_module_is_described() -> None:
    assert modules() == sorted(CALLS)


@pytest.mark.parametrize("module", modules())
def test_modules_meet_only_through_the_public_interface(module: str) -> None:
    inner = [
        f"{path} -> {'.'.join(parts)}"
        for path, parts in foreign(module)
        if len(parts) < 2 or parts[1] != "public"
    ]

    assert inner == []


@pytest.mark.parametrize("module", modules())
def test_modules_call_only_the_allowed_ones(module: str) -> None:
    extra = [
        f"{path} -> {parts[0]}"
        for path, parts in foreign(module)
        if parts[0] not in CALLS[module]
        and not (parts[0] == ONLY_IN_ROUTERS and "router" in Path(path).name)
    ]

    assert extra == []
