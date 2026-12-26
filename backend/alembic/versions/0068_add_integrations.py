from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0068"
down_revision: str | None = "0067"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


SYSTEMS = "system IN ('company_registry', 'credit_bureau', 'accounting', 'e_signature')"


def upgrade() -> None:
    op.create_table(
        "integration_settings",
        sa.Column("system", sa.String(length=20), nullable=False),
        sa.Column("is_enabled", sa.Boolean(), nullable=False),
        sa.Column("updated_by_id", sa.Uuid(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(SYSTEMS, name=op.f("ck_integration_settings_system")),
        sa.ForeignKeyConstraint(
            ["updated_by_id"],
            ["users.id"],
            name=op.f("fk_integration_settings_updated_by_id_users"),
        ),
        sa.PrimaryKeyConstraint("system", name=op.f("pk_integration_settings")),
    )
    op.create_table(
        "integration_exchanges",
        sa.Column("system", sa.String(length=20), nullable=False),
        sa.Column("operation", sa.String(length=10), nullable=False),
        sa.Column("application_id", sa.Uuid(), nullable=True),
        sa.Column("requested_by_id", sa.Uuid(), nullable=False),
        sa.Column("outcome", sa.String(length=10), nullable=False),
        sa.Column("simulated", sa.Boolean(), nullable=False),
        sa.Column("answer", sa.JSON(), nullable=True),
        sa.Column("duration_ms", sa.Integer(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(SYSTEMS, name=op.f("ck_integration_exchanges_system")),
        sa.CheckConstraint(
            "operation IN ('check', 'request')", name=op.f("ck_integration_exchanges_operation")
        ),
        sa.CheckConstraint(
            "outcome IN ('ok', 'failed')", name=op.f("ck_integration_exchanges_outcome")
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_integration_exchanges_application_id_applications"),
        ),
        sa.ForeignKeyConstraint(
            ["requested_by_id"],
            ["users.id"],
            name=op.f("fk_integration_exchanges_requested_by_id_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_integration_exchanges")),
    )
    op.create_index(
        "ix_integration_exchanges_application",
        "integration_exchanges",
        ["application_id", "system", "created_at"],
    )


def downgrade() -> None:
    op.drop_table("integration_exchanges")
    op.drop_table("integration_settings")
