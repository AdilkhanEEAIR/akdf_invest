from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "llm_calls",
        sa.Column("request_id", sa.String(length=36), nullable=True),
        sa.Column("application_id", sa.Uuid(), nullable=True),
        sa.Column("task", sa.String(length=20), nullable=False),
        sa.Column("provider", sa.String(length=30), nullable=False),
        sa.Column("model", sa.String(length=100), nullable=False),
        sa.Column("outcome", sa.String(length=20), nullable=False),
        sa.Column("attempt", sa.Integer(), nullable=False),
        sa.Column("chain_position", sa.Integer(), nullable=False),
        sa.Column("prompt_tokens", sa.Integer(), nullable=True),
        sa.Column("completion_tokens", sa.Integer(), nullable=True),
        sa.Column("duration_ms", sa.Integer(), nullable=False),
        sa.Column("error_message", sa.String(length=500), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "outcome IN ('success', 'cache_hit', 'rate_limited', 'timeout', "
            "'provider_error', 'invalid_output', 'skipped_limit')",
            name=op.f("ck_llm_calls_outcome"),
        ),
        sa.CheckConstraint(
            "task IN ('extraction', 'classification', 'comparison', 'summary', 'assistant')",
            name=op.f("ck_llm_calls_task"),
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_llm_calls_application_id_applications"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_llm_calls")),
    )
    with op.batch_alter_table("llm_calls", schema=None) as batch_op:
        batch_op.create_index("ix_llm_calls_created", ["created_at"], unique=False)
        batch_op.create_index(
            "ix_llm_calls_provider_created", ["provider", "created_at"], unique=False
        )
        batch_op.create_index("ix_llm_calls_task", ["task"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("llm_calls", schema=None) as batch_op:
        batch_op.drop_index("ix_llm_calls_task")
        batch_op.drop_index("ix_llm_calls_provider_created")
        batch_op.drop_index("ix_llm_calls_created")

    op.drop_table("llm_calls")
