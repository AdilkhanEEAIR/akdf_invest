from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0048"
down_revision: str | None = "0047"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "management_packs",
        sa.Column("month", sa.String(length=7), nullable=False),
        sa.Column("locale", sa.String(length=2), nullable=False),
        sa.Column("xlsx_key", sa.String(length=100), nullable=False),
        sa.Column("pptx_key", sa.String(length=100), nullable=False),
        sa.Column("created_by_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["created_by_id"], ["users.id"], name=op.f("fk_management_packs_created_by_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_management_packs")),
        sa.UniqueConstraint("month", "locale", name=op.f("uq_management_packs_month")),
    )


def downgrade() -> None:
    op.drop_table("management_packs")
