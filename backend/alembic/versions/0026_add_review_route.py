import json
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any

import sqlalchemy as sa
from alembic import op

revision: str = "0026"
down_revision: str | None = "0025"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ROUTE = Path(__file__).resolve().parents[1] / "data" / "0026_review_route.json"

Config = dict[str, Any]

profiles = sa.table(
    "fund_profiles",
    sa.column("id", sa.Uuid()),
    sa.column("is_active", sa.Boolean()),
    sa.column("version", sa.Integer()),
    sa.column("config", sa.JSON()),
)


def load_defaults() -> Config:
    data: Config = json.loads(ROUTE.read_text(encoding="utf-8"))
    return data


def with_route(config: Config) -> Config:
    defaults = load_defaults()
    return {**config, **{key: value for key, value in defaults.items() if key not in config}}


def without_route(config: Config) -> Config:
    defaults = load_defaults()
    return {
        key: value for key, value in config.items() if key not in defaults or value != defaults[key]
    }


def _change_active(change: Callable[[Config], Config], version_step: int) -> None:
    connection = op.get_bind()
    rows = connection.execute(
        sa.select(profiles.c.id, profiles.c.version, profiles.c.config).where(
            profiles.c.is_active.is_(True)
        )
    )
    for profile_id, version, config in rows.all():
        changed = change(config)
        if changed == config:
            continue
        connection.execute(
            sa.update(profiles)
            .where(profiles.c.id == profile_id)
            .values(config=changed, version=version + version_step)
        )


def upgrade() -> None:
    _change_active(with_route, 1)


def downgrade() -> None:
    _change_active(without_route, -1)
