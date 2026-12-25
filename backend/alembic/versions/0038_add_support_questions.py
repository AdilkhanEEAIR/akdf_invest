from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0038"
down_revision: str | None = "0037"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

BEFORE = (
    "application.submitted",
    "application.ready_for_review",
    "application.info_requested",
    "application.info_answered",
    "application.info_request_cancelled",
    "application.sent_to_committee",
    "application.approved",
    "application.rejected",
    "application.withdrawn",
    "application.deadline_approaching",
    "application.stage_due_soon",
    "application.stage_overdue",
    "application.returned",
)
ADDED = "question.answered"


def replace_check(values: Sequence[str]) -> None:
    allowed = ", ".join(f"'{value}'" for value in values)
    with op.batch_alter_table("notifications", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_notifications_type"), type_="check")
        batch_op.create_check_constraint("type", f"type IN ({allowed})")


def upgrade() -> None:
    op.create_table(
        "support_questions",
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("locale", sa.String(length=2), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("code_hash", sa.String(length=64), nullable=True),
        sa.Column("status", sa.String(length=10), nullable=False),
        sa.Column("answer", sa.Text(), nullable=True),
        sa.Column("handled_by_id", sa.Uuid(), nullable=True),
        sa.Column("handled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('new', 'answered', 'closed')", name=op.f("ck_support_questions_status")
        ),
        sa.CheckConstraint(
            "locale IN ('ru', 'ky', 'en')", name=op.f("ck_support_questions_locale")
        ),
        sa.CheckConstraint(
            "(user_id IS NULL) != (code_hash IS NULL)", name=op.f("ck_support_questions_asked_by")
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_support_questions_user_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["handled_by_id"], ["users.id"], name=op.f("fk_support_questions_handled_by_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_support_questions")),
        sa.UniqueConstraint("code_hash", name=op.f("uq_support_questions_code_hash")),
    )
    op.create_index(
        "ix_support_questions_status_created", "support_questions", ["status", "created_at"]
    )
    op.create_index(op.f("ix_support_questions_user_id"), "support_questions", ["user_id"])
    replace_check((*BEFORE, ADDED))


def downgrade() -> None:
    op.execute(sa.text("DELETE FROM notifications WHERE type = :added").bindparams(added=ADDED))
    replace_check(BEFORE)
    op.drop_index(op.f("ix_support_questions_user_id"), table_name="support_questions")
    op.drop_index("ix_support_questions_status_created", table_name="support_questions")
    op.drop_table("support_questions")
