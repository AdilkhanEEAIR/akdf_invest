import json
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import NAMESPACE_URL, UUID, uuid5

import sqlalchemy as sa
from alembic import op

revision: str = "0024"
down_revision: str | None = "0023"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PUBLISHED = Path(__file__).resolve().parents[1] / "data" / "0024_published_sectors.json"
PRIORITY = "priority_sector_codes"

sectors = sa.table(
    "sectors",
    sa.column("id", sa.Uuid()),
    sa.column("code", sa.String()),
    sa.column("name_ru", sa.String()),
    sa.column("name_ky", sa.String()),
    sa.column("name_en", sa.String()),
    sa.column("is_active", sa.Boolean()),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("updated_at", sa.DateTime(timezone=True)),
)
profiles = sa.table(
    "fund_profiles",
    sa.column("id", sa.Uuid()),
    sa.column("is_active", sa.Boolean()),
    sa.column("version", sa.Integer()),
    sa.column("config", sa.JSON()),
)


def load_published() -> dict[str, Any]:
    data: dict[str, Any] = json.loads(PUBLISHED.read_text(encoding="utf-8"))
    return data


def stable_id(code: str) -> UUID:
    return uuid5(NAMESPACE_URL, f"akdf-invest/sector/{code}")


def _rename(current: dict[str, str], target: dict[str, str]) -> None:
    op.get_bind().execute(
        sa.update(sectors)
        .where(
            sectors.c.code == current["code"],
            sectors.c.name_ru == current["name_ru"],
            sectors.c.name_ky == current["name_ky"],
            sectors.c.name_en == current["name_en"],
        )
        .values(
            name_ru=target["name_ru"],
            name_ky=target["name_ky"],
            name_en=target["name_en"],
        )
    )


def _set_priority(codes: dict[UUID, list[str]], version_step: int) -> None:
    connection = op.get_bind()
    rows = connection.execute(
        sa.select(profiles.c.id, profiles.c.version, profiles.c.config).where(
            profiles.c.id.in_(codes)
        )
    )
    for profile_id, version, config in rows.all():
        parameters = {**config["parameters"], PRIORITY: codes[profile_id]}
        connection.execute(
            sa.update(profiles)
            .where(profiles.c.id == profile_id)
            .values(config={**config, "parameters": parameters}, version=version + version_step)
        )


def _active_priority() -> dict[UUID, list[str]]:
    rows = op.get_bind().execute(
        sa.select(profiles.c.id, profiles.c.config).where(profiles.c.is_active.is_(True))
    )
    return {profile_id: list(config["parameters"].get(PRIORITY, [])) for profile_id, config in rows}


def upgrade() -> None:
    published = load_published()
    known = set(op.get_bind().execute(sa.select(sectors.c.code)).scalars())
    now = datetime.now(UTC)
    added = [
        {
            "id": stable_id(row["code"]),
            "is_active": True,
            "created_at": now,
            "updated_at": now,
            **row,
        }
        for row in published["new"]
        if row["code"] not in known
    ]
    if added:
        op.bulk_insert(sectors, added)
    for pair in published["renamed"]:
        _rename(pair["old"], pair["new"])
    _set_priority(
        {
            profile_id: list(dict.fromkeys([*codes, *published[PRIORITY]]))
            for profile_id, codes in _active_priority().items()
        },
        1,
    )


def downgrade() -> None:
    published = load_published()
    _set_priority(
        {
            profile_id: [code for code in codes if code not in published[PRIORITY]]
            for profile_id, codes in _active_priority().items()
        },
        -1,
    )
    for pair in published["renamed"]:
        _rename(pair["new"], pair["old"])
    connection = op.get_bind()
    applications = sa.table("applications", sa.column("sector_id", sa.Uuid()))
    projects = sa.table("portfolio_projects", sa.column("sector_id", sa.Uuid()))
    connection.execute(
        sa.delete(sectors).where(
            sectors.c.id.in_([stable_id(row["code"]) for row in published["new"]]),
            sectors.c.id.not_in(
                sa.select(applications.c.sector_id).where(applications.c.sector_id.is_not(None))
            ),
            sectors.c.id.not_in(sa.select(projects.c.sector_id)),
        )
    )
