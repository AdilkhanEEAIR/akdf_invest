from collections.abc import Sequence
from uuid import NAMESPACE_URL, uuid5

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

BISHKEK_REGION_ID = uuid5(NAMESPACE_URL, "akdf-invest/region/bishkek")


def upgrade() -> None:
    organizations = sa.table("organizations", sa.column("region_id", sa.Uuid()))
    op.execute(
        sa.update(organizations)
        .where(organizations.c.region_id.is_(None))
        .values(region_id=BISHKEK_REGION_ID)
    )
    with op.batch_alter_table("organizations", schema=None) as batch_op:
        batch_op.alter_column("region_id", existing_type=sa.Uuid(), nullable=False)


def downgrade() -> None:
    with op.batch_alter_table("organizations", schema=None) as batch_op:
        batch_op.alter_column("region_id", existing_type=sa.Uuid(), nullable=True)
