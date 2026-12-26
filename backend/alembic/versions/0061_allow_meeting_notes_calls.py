from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0061"
down_revision: str | None = "0060"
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
)
NEW_TASK = "meeting_notes"


def replace_tasks(values: Sequence[str]) -> None:
    allowed = ", ".join(f"'{value}'" for value in values)
    with op.batch_alter_table("llm_calls", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_llm_calls_task"), type_="check")
        batch_op.create_check_constraint("task", f"task IN ({allowed})")


def upgrade() -> None:
    replace_tasks((*TASKS, NEW_TASK))


def downgrade() -> None:
    calls = sa.table("llm_calls", sa.column("task", sa.String()))
    op.execute(sa.delete(calls).where(calls.c.task == NEW_TASK))
    replace_tasks(TASKS)
