from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0060"
down_revision: str | None = "0059"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OUTCOMES = "outcome IN ('answered', 'no_answer', 'off_topic', 'unavailable')"


def upgrade() -> None:
    op.create_table(
        "assistant_dialogs",
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("locale", sa.String(length=2), nullable=False),
        sa.Column("article_ids", sa.JSON(), nullable=False),
        sa.Column("outcome", sa.String(length=12), nullable=False),
        sa.Column("rating", sa.String(length=4), nullable=True),
        sa.Column("handled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(OUTCOMES, name=op.f("ck_assistant_dialogs_outcome")),
        sa.CheckConstraint("rating IN ('up', 'down')", name=op.f("ck_assistant_dialogs_rating")),
        sa.CheckConstraint(
            "locale IN ('ru', 'ky', 'en')", name=op.f("ck_assistant_dialogs_locale")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_assistant_dialogs")),
    )
    with op.batch_alter_table("assistant_dialogs", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_assistant_dialogs_created_at"), ["created_at"], unique=False
        )


def downgrade() -> None:
    with op.batch_alter_table("assistant_dialogs", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_assistant_dialogs_created_at"))
    op.drop_table("assistant_dialogs")
