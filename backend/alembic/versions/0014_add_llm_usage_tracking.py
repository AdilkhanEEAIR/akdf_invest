from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "llm_provider_states",
        sa.Column("provider", sa.String(length=30), nullable=False),
        sa.Column("model", sa.String(length=100), nullable=False),
        sa.Column("cooldown_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("consecutive_failures", sa.Integer(), nullable=False),
        sa.Column("last_error", sa.String(length=500), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_llm_provider_states")),
        sa.UniqueConstraint("provider", "model", name=op.f("uq_llm_provider_states_provider")),
    )
    op.create_table(
        "llm_usage_windows",
        sa.Column("provider", sa.String(length=30), nullable=False),
        sa.Column("model", sa.String(length=100), nullable=False),
        sa.Column("window_kind", sa.String(length=10), nullable=False),
        sa.Column("window_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("requests", sa.Integer(), nullable=False),
        sa.Column("tokens", sa.Integer(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint(
            "window_kind IN ('minute', 'day')", name=op.f("ck_llm_usage_windows_window_kind")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_llm_usage_windows")),
        sa.UniqueConstraint(
            "provider",
            "model",
            "window_kind",
            "window_start",
            name=op.f("uq_llm_usage_windows_provider"),
        ),
    )


def downgrade() -> None:
    op.drop_table("llm_usage_windows")
    op.drop_table("llm_provider_states")
