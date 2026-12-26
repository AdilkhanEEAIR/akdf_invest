from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0062"
down_revision: str | None = "0061"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TASKS = (
    "extraction",
    "classification",
    "comparison",
    "summary",
    "assistant",
    "model_rows",
    "plan_sections",
    "conclusion_draft",
    "meeting_notes",
)
NEW_TASK = "project_question"


def replace_tasks(values: Sequence[str]) -> None:
    allowed = ", ".join(f"'{value}'" for value in values)
    with op.batch_alter_table("llm_calls", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_llm_calls_task"), type_="check")
        batch_op.create_check_constraint("task", f"task IN ({allowed})")


def upgrade() -> None:
    replace_tasks((*TASKS, NEW_TASK))
    op.create_table(
        "project_questions",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("question", sa.String(length=300), nullable=False),
        sa.Column("statements", sa.JSON(), nullable=False),
        sa.Column("viewed", sa.JSON(), nullable=False),
        sa.Column("unread", sa.JSON(), nullable=False),
        sa.Column("hidden", sa.Integer(), nullable=False),
        sa.Column("provider", sa.String(length=30), nullable=False),
        sa.Column("model", sa.String(length=100), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_project_questions_application_id_applications"),
        ),
        sa.ForeignKeyConstraint(
            ["author_id"], ["users.id"], name=op.f("fk_project_questions_author_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_project_questions")),
    )
    op.create_index(
        "ix_project_questions_application", "project_questions", ["application_id", "created_at"]
    )


def downgrade() -> None:
    op.drop_index("ix_project_questions_application", table_name="project_questions")
    op.drop_table("project_questions")
    calls = sa.table("llm_calls", sa.column("task", sa.String()))
    op.execute(sa.delete(calls).where(calls.c.task == NEW_TASK))
    replace_tasks(TASKS)
