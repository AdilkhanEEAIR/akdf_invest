import json
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any

import sqlalchemy as sa
from alembic import op

revision: str = "0025"
down_revision: str | None = "0024"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TEXTS = Path(__file__).resolve().parents[1] / "data" / "0025_conditions_text.json"

Item = dict[str, str]
Texts = dict[str, list[Item]]

profiles = sa.table(
    "fund_profiles",
    sa.column("id", sa.Uuid()),
    sa.column("is_active", sa.Boolean()),
    sa.column("version", sa.Integer()),
    sa.column("rules_text", sa.JSON()),
)


def load_texts() -> dict[str, Any]:
    data: dict[str, Any] = json.loads(TEXTS.read_text(encoding="utf-8"))
    return data


def _replace(
    items: list[Item], replaced: dict[str, Any], language: str, old: str, new: str
) -> list[Item]:
    result: list[Item] = []
    for item in items:
        bodies = replaced.get(item["id"], {}).get(language)
        if bodies is not None and item["body"] == bodies[old]:
            result.append({**item, "body": bodies[new]})
        else:
            result.append(item)
    return result


def with_texts(texts: Texts) -> Texts:
    data = load_texts()
    result: Texts = {}
    for language, items in texts.items():
        known = {item["id"] for item in items}
        added = [item for item in data["added"].get(language, []) if item["id"] not in known]
        ids = [item["id"] for item in items]
        place = ids.index(data["after"]) + 1 if data["after"] in ids else len(items)
        merged = [*items[:place], *added, *items[place:]]
        result[language] = _replace(merged, data["replaced"], language, "old", "new")
    return result


def without_texts(texts: Texts) -> Texts:
    data = load_texts()
    result: Texts = {}
    for language, items in texts.items():
        ours = data["added"].get(language, [])
        kept = [item for item in items if item not in ours]
        result[language] = _replace(kept, data["replaced"], language, "new", "old")
    return result


def _change_active(change: Callable[[Texts], Texts], version_step: int) -> None:
    connection = op.get_bind()
    rows = connection.execute(
        sa.select(profiles.c.id, profiles.c.version, profiles.c.rules_text).where(
            profiles.c.is_active.is_(True)
        )
    )
    for profile_id, version, texts in rows.all():
        changed = change(texts)
        if changed == texts:
            continue
        connection.execute(
            sa.update(profiles)
            .where(profiles.c.id == profile_id)
            .values(rules_text=changed, version=version + version_step)
        )


def upgrade() -> None:
    _change_active(with_texts, 1)


def downgrade() -> None:
    _change_active(without_texts, -1)
