from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0057"
down_revision: str | None = "0056"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "exit_plans",
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("way", sa.String(length=20), nullable=False),
        sa.Column("planned_on", sa.Date(), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "way IN ('founders_buyback', 'strategic_sale', 'third_party_sale', 'other')",
            name=op.f("ck_exit_plans_way"),
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["portfolio_projects.id"],
            name=op.f("fk_exit_plans_project_id_portfolio_projects"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_exit_plans")),
        sa.UniqueConstraint("project_id", name=op.f("uq_exit_plans_project_id")),
    )
    op.create_table(
        "project_cashflows",
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("paid_on", sa.Date(), nullable=False),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_by_id", sa.Uuid(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "kind IN ('investment', 'dividend', 'buyout', 'other')",
            name=op.f("ck_project_cashflows_kind"),
        ),
        sa.CheckConstraint("amount > 0", name=op.f("ck_project_cashflows_amount_positive")),
        sa.ForeignKeyConstraint(
            ["created_by_id"], ["users.id"], name=op.f("fk_project_cashflows_created_by_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["portfolio_projects.id"],
            name=op.f("fk_project_cashflows_project_id_portfolio_projects"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_project_cashflows")),
    )
    with op.batch_alter_table("project_cashflows", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_project_cashflows_project_id"), ["project_id"], unique=False
        )

    op.create_table(
        "exit_payments",
        sa.Column("plan_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("due_on", sa.Date(), nullable=False),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint("amount > 0", name=op.f("ck_exit_payments_amount_positive")),
        sa.ForeignKeyConstraint(
            ["plan_id"], ["exit_plans.id"], name=op.f("fk_exit_payments_plan_id_exit_plans")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_exit_payments")),
        sa.UniqueConstraint("plan_id", "position", name=op.f("uq_exit_payments_plan_id")),
    )


def downgrade() -> None:
    op.drop_table("exit_payments")
    with op.batch_alter_table("project_cashflows", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_project_cashflows_project_id"))

    op.drop_table("project_cashflows")
    op.drop_table("exit_plans")
