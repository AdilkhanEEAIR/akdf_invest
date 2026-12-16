import json
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any

import sqlalchemy as sa
from alembic import op

revision: str = "0023"
down_revision: str | None = "0022"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

LIMITS = Path(__file__).resolve().parents[1] / "data" / "0023_investment_limits.json"

Config = dict[str, Any]

profiles = sa.table(
    "fund_profiles",
    sa.column("id", sa.Uuid()),
    sa.column("is_active", sa.Boolean()),
    sa.column("version", sa.Integer()),
    sa.column("config", sa.JSON()),
)


def load_limits() -> Config:
    data: Config = json.loads(LIMITS.read_text(encoding="utf-8"))
    return data


def with_limits(config: Config) -> Config:
    limits = load_limits()
    known = {rule["code"] for rule in config["rules"]}
    added = [rule for rule in limits["rules"] if rule["code"] not in known]
    defaults = {rule["parameter"]: limits["parameters"][rule["parameter"]] for rule in added}
    return {
        **config,
        "parameters": {**defaults, **config["parameters"]},
        "rules": [*config["rules"], *added],
    }


def without_limits(config: Config) -> Config:
    limits = load_limits()
    ours = {(rule["code"], rule["parameter"]) for rule in limits["rules"]}
    kept = [rule for rule in config["rules"] if (rule["code"], rule["parameter"]) not in ours]
    used = {rule["parameter"] for rule in kept}
    parameters = {
        name: value
        for name, value in config["parameters"].items()
        if name not in limits["parameters"] or name in used
    }
    return {**config, "parameters": parameters, "rules": kept}


def _change_active(change: Callable[[Config], Config], version_step: int) -> None:
    connection = op.get_bind()
    rows = connection.execute(
        sa.select(profiles.c.id, profiles.c.version, profiles.c.config).where(
            profiles.c.is_active.is_(True)
        )
    )
    for profile_id, version, config in rows.all():
        connection.execute(
            sa.update(profiles)
            .where(profiles.c.id == profile_id)
            .values(config=change(config), version=version + version_step)
        )


def upgrade() -> None:
    _change_active(with_limits, 1)


def downgrade() -> None:
    _change_active(without_limits, -1)
