from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0070"
down_revision: str | None = "0069"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

KINDS = (
    "extraction",
    "classification",
    "comparison",
    "summary",
    "financial_model",
    "completeness",
    "conclusion_draft",
)
NEW_KIND = "bank_statement"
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
    "project_question",
)
NEW_TASK = "statement_columns"
REQUIREMENT = "bank_statements"


def replace_check(table: str, column: str, values: Sequence[str]) -> None:
    allowed = ", ".join(f"'{value}'" for value in values)
    with op.batch_alter_table(table, schema=None) as batch_op:
        batch_op.drop_constraint(op.f(f"ck_{table}_{column}"), type_="check")
        batch_op.create_check_constraint(column, f"{column} IN ({allowed})")


def allow_extensions(extensions: list[str]) -> None:
    requirements = sa.table(
        "document_requirements", sa.column("code", sa.String()), sa.column("extensions", sa.JSON())
    )
    op.execute(
        sa.update(requirements)
        .where(requirements.c.code == REQUIREMENT)
        .values(extensions=extensions)
    )


def upgrade() -> None:
    replace_check("ai_analyses", "kind", (*KINDS, NEW_KIND))
    replace_check("llm_calls", "task", (*TASKS, NEW_TASK))
    allow_extensions(["pdf", "xlsx"])


def downgrade() -> None:
    allow_extensions(["pdf"])
    analyses = sa.table("ai_analyses", sa.column("kind", sa.String()))
    calls = sa.table("llm_calls", sa.column("task", sa.String()))
    op.execute(sa.delete(analyses).where(analyses.c.kind == NEW_KIND))
    op.execute(sa.delete(calls).where(calls.c.task == NEW_TASK))
    replace_check("ai_analyses", "kind", KINDS)
    replace_check("llm_calls", "task", TASKS)
