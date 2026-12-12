from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "applications",
        sa.Column("seq", sa.Integer(), nullable=True),
        sa.Column("number", sa.String(length=20), nullable=True),
        sa.Column("fund_profile_id", sa.Uuid(), nullable=False),
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("created_by_id", sa.Uuid(), nullable=False),
        sa.Column("assigned_analyst_id", sa.Uuid(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("current_step", sa.String(length=20), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=150), nullable=True),
        sa.Column("sector_id", sa.Uuid(), nullable=True),
        sa.Column("project_region_id", sa.Uuid(), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("goals", sa.Text(), nullable=True),
        sa.Column("new_jobs_count", sa.Integer(), nullable=True),
        sa.Column("planned_start_date", sa.Date(), nullable=True),
        sa.Column("implementation_months", sa.Integer(), nullable=True),
        sa.Column("prohibited_flags", sa.JSON(), nullable=True),
        sa.Column("financing_type", sa.String(length=10), nullable=True),
        sa.Column("total_project_cost", sa.BigInteger(), nullable=True),
        sa.Column("requested_amount", sa.BigInteger(), nullable=True),
        sa.Column("own_contribution", sa.BigInteger(), nullable=True),
        sa.Column("other_financing", sa.BigInteger(), nullable=False),
        sa.Column("investment_term_months", sa.Integer(), nullable=True),
        sa.Column("current_annual_revenue", sa.BigInteger(), nullable=True),
        sa.Column("projected_annual_revenue", sa.BigInteger(), nullable=True),
        sa.Column("projected_annual_net_profit", sa.BigInteger(), nullable=True),
        sa.Column("payback_months", sa.Integer(), nullable=True),
        sa.Column("exit_strategy", sa.String(length=30), nullable=True),
        sa.Column("exit_strategy_note", sa.Text(), nullable=True),
        sa.Column("company_snapshot", sa.JSON(), nullable=True),
        sa.Column("consent_accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decision_due_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("withdrawal_reason", sa.Text(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "current_step IN ('company', 'project', 'finance', 'documents', 'review')",
            name=op.f("ck_applications_current_step"),
        ),
        sa.CheckConstraint(
            "exit_strategy IN ('founders_buyback', 'strategic_sale', 'third_party_sale', 'other')",
            name=op.f("ck_applications_exit_strategy"),
        ),
        sa.CheckConstraint(
            "financing_type IN ('equity', 'loan', 'grant')",
            name=op.f("ck_applications_financing_type"),
        ),
        sa.CheckConstraint(
            "status IN ('draft', 'submitted', 'prescreening', 'in_review', 'info_requested', "
            "'committee', 'approved', 'rejected', 'withdrawn')",
            name=op.f("ck_applications_status"),
        ),
        sa.ForeignKeyConstraint(
            ["assigned_analyst_id"],
            ["users.id"],
            name=op.f("fk_applications_assigned_analyst_id_users"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_id"], ["users.id"], name=op.f("fk_applications_created_by_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["fund_profile_id"],
            ["fund_profiles.id"],
            name=op.f("fk_applications_fund_profile_id_fund_profiles"),
        ),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name=op.f("fk_applications_organization_id_organizations"),
        ),
        sa.ForeignKeyConstraint(
            ["project_region_id"],
            ["regions.id"],
            name=op.f("fk_applications_project_region_id_regions"),
        ),
        sa.ForeignKeyConstraint(
            ["sector_id"], ["sectors.id"], name=op.f("fk_applications_sector_id_sectors")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_applications")),
        sa.UniqueConstraint("number", name=op.f("uq_applications_number")),
        sa.UniqueConstraint("seq", name=op.f("uq_applications_seq")),
    )
    with op.batch_alter_table("applications", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_applications_assigned_analyst_id"), ["assigned_analyst_id"], unique=False
        )
        batch_op.create_index(
            batch_op.f("ix_applications_decision_due_at"), ["decision_due_at"], unique=False
        )
        batch_op.create_index(
            batch_op.f("ix_applications_organization_id"), ["organization_id"], unique=False
        )
        batch_op.create_index(batch_op.f("ix_applications_sector_id"), ["sector_id"], unique=False)
        batch_op.create_index(batch_op.f("ix_applications_status"), ["status"], unique=False)

    op.create_table(
        "application_status_history",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("transition_code", sa.String(length=5), nullable=False),
        sa.Column("from_status", sa.String(length=20), nullable=True),
        sa.Column("to_status", sa.String(length=20), nullable=False),
        sa.Column("actor_id", sa.Uuid(), nullable=True),
        sa.Column("actor_role", sa.String(length=20), nullable=False),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["actor_id"], ["users.id"], name=op.f("fk_application_status_history_actor_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_application_status_history_application_id_applications"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_application_status_history")),
    )
    with op.batch_alter_table("application_status_history", schema=None) as batch_op:
        batch_op.create_index(
            "ix_application_status_history_application_created",
            ["application_id", "created_at"],
            unique=False,
        )

    op.create_table(
        "rule_evaluations",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("fund_profile_id", sa.Uuid(), nullable=False),
        sa.Column("fund_profile_version", sa.Integer(), nullable=False),
        sa.Column("overall", sa.String(length=30), nullable=False),
        sa.Column("results", sa.JSON(), nullable=False),
        sa.Column("input_snapshot", sa.JSON(), nullable=False),
        sa.Column("triggered_by_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "overall IN ('eligible', 'eligible_with_warnings', 'not_eligible')",
            name=op.f("ck_rule_evaluations_overall"),
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_rule_evaluations_application_id_applications"),
        ),
        sa.ForeignKeyConstraint(
            ["fund_profile_id"],
            ["fund_profiles.id"],
            name=op.f("fk_rule_evaluations_fund_profile_id_fund_profiles"),
        ),
        sa.ForeignKeyConstraint(
            ["triggered_by_id"],
            ["users.id"],
            name=op.f("fk_rule_evaluations_triggered_by_id_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_rule_evaluations")),
    )
    with op.batch_alter_table("rule_evaluations", schema=None) as batch_op:
        batch_op.create_index(
            "ix_rule_evaluations_application_created",
            ["application_id", "created_at"],
            unique=False,
        )


def downgrade() -> None:
    with op.batch_alter_table("rule_evaluations", schema=None) as batch_op:
        batch_op.drop_index("ix_rule_evaluations_application_created")

    op.drop_table("rule_evaluations")
    with op.batch_alter_table("application_status_history", schema=None) as batch_op:
        batch_op.drop_index("ix_application_status_history_application_created")

    op.drop_table("application_status_history")
    with op.batch_alter_table("applications", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_applications_status"))
        batch_op.drop_index(batch_op.f("ix_applications_sector_id"))
        batch_op.drop_index(batch_op.f("ix_applications_organization_id"))
        batch_op.drop_index(batch_op.f("ix_applications_decision_due_at"))
        batch_op.drop_index(batch_op.f("ix_applications_assigned_analyst_id"))

    op.drop_table("applications")
