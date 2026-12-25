from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0036"
down_revision: str | None = "0035"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "contact_log",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("happened_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("participants", sa.String(length=300), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("next_step", sa.String(length=300), nullable=True),
        sa.Column("next_step_due", sa.Date(), nullable=True),
        sa.Column("step_done_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("step_done_by_id", sa.Uuid(), nullable=True),
        sa.Column("edited_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "kind IN ('call', 'meeting', 'visit', 'email')", name=op.f("ck_contact_log_kind")
        ),
        sa.CheckConstraint(
            "(next_step IS NULL) = (next_step_due IS NULL)", name=op.f("ck_contact_log_next_step")
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_contact_log_application_id_applications"),
        ),
        sa.ForeignKeyConstraint(
            ["author_id"], ["users.id"], name=op.f("fk_contact_log_author_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["step_done_by_id"], ["users.id"], name=op.f("fk_contact_log_step_done_by_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_contact_log")),
    )
    op.create_index(
        op.f("ix_contact_log_application_id"), "contact_log", ["application_id"], unique=False
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_contact_log_application_id"), table_name="contact_log")
    op.drop_table("contact_log")
