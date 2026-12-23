from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0033"
down_revision: str | None = "0032"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "document_checks",
        sa.Column("document_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("findings", sa.JSON(), nullable=False),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint(
            "status IN ('pending', 'done', 'not_applicable', 'failed')",
            name=op.f("ck_document_checks_status"),
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.id"],
            name=op.f("fk_document_checks_document_id_documents"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_document_checks")),
        sa.UniqueConstraint("document_id", name=op.f("uq_document_checks_document_id")),
    )


def downgrade() -> None:
    op.drop_table("document_checks")
