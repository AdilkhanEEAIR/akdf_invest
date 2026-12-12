from collections.abc import Sequence
from typing import Any

import sqlalchemy as sa
from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

REQUIRED = ["business_plan", "financial_model"]

profiles = sa.table(
    "fund_profiles",
    sa.column("id", sa.Uuid()),
    sa.column("code", sa.String()),
    sa.column("version", sa.Integer()),
    sa.column("config", sa.JSON()),
)


def _set_required(kinds: list[str], version_step: int) -> None:
    connection = op.get_bind()
    rows = connection.execute(
        sa.select(profiles.c.id, profiles.c.version, profiles.c.config).where(
            profiles.c.code == "default"
        )
    )
    for profile_id, version, config in rows.all():
        updated: dict[str, Any] = {**config, "required_document_kinds": kinds}
        connection.execute(
            sa.update(profiles)
            .where(profiles.c.id == profile_id)
            .values(config=updated, version=version + version_step)
        )


def upgrade() -> None:
    _set_required(REQUIRED, 1)


def downgrade() -> None:
    _set_required([], -1)
