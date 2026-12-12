import calendar
import uuid
from collections.abc import Sequence
from datetime import UTC, date, datetime

import sqlalchemy as sa
from alembic import op

revision: str = "0021"
down_revision: str | None = "0020"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "portfolio_projects",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=150), nullable=False),
        sa.Column("sector_id", sa.Uuid(), nullable=False),
        sa.Column("region_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=10), nullable=False),
        sa.Column("invested_amount", sa.BigInteger(), nullable=False),
        sa.Column("fund_share_percent", sa.Double(), nullable=False),
        sa.Column("planned_jobs", sa.Integer(), nullable=False),
        sa.Column("investment_date", sa.Date(), nullable=False),
        sa.Column("planned_exit_date", sa.Date(), nullable=False),
        sa.Column("exited_at", sa.Date(), nullable=True),
        sa.Column("exit_note", sa.Text(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('active', 'exited')", name=op.f("ck_portfolio_projects_status")
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_portfolio_projects_application_id_applications"),
        ),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name=op.f("fk_portfolio_projects_organization_id_organizations"),
        ),
        sa.ForeignKeyConstraint(
            ["region_id"], ["regions.id"], name=op.f("fk_portfolio_projects_region_id_regions")
        ),
        sa.ForeignKeyConstraint(
            ["sector_id"], ["sectors.id"], name=op.f("fk_portfolio_projects_sector_id_sectors")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_portfolio_projects")),
        sa.UniqueConstraint("application_id", name=op.f("uq_portfolio_projects_application_id")),
    )
    op.create_table(
        "portfolio_metrics",
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("period", sa.String(length=7), nullable=False),
        sa.Column("metric", sa.String(length=20), nullable=False),
        sa.Column("plan_value", sa.BigInteger(), nullable=True),
        sa.Column("fact_value", sa.BigInteger(), nullable=True),
        sa.Column("updated_by_id", sa.Uuid(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "metric IN ('revenue', 'net_profit', 'jobs')", name=op.f("ck_portfolio_metrics_metric")
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["portfolio_projects.id"],
            name=op.f("fk_portfolio_metrics_project_id_portfolio_projects"),
        ),
        sa.ForeignKeyConstraint(
            ["updated_by_id"], ["users.id"], name=op.f("fk_portfolio_metrics_updated_by_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_portfolio_metrics")),
        sa.UniqueConstraint(
            "project_id", "period", "metric", name=op.f("uq_portfolio_metrics_project_id")
        ),
    )
    backfill_projects()


def _add_months(day: date, months: int) -> date:
    month_index = day.month - 1 + months
    year = day.year + month_index // 12
    month = month_index % 12 + 1
    return date(year, month, min(day.day, calendar.monthrange(year, month)[1]))


def backfill_projects() -> None:
    bind = op.get_bind()
    rows = bind.execute(
        sa.text(
            "SELECT a.id, a.organization_id, a.title, a.number, a.sector_id, "
            "a.project_region_id, a.requested_amount, a.new_jobs_count, "
            "a.investment_term_months, a.decided_at, d.approved_amount, "
            "d.approved_share_percent FROM applications a "
            "JOIN decisions d ON d.application_id = a.id "
            "WHERE d.outcome = 'approved' AND a.sector_id IS NOT NULL "
            "AND a.project_region_id IS NOT NULL"
        ).columns(
            sa.column("id", sa.Uuid()),
            sa.column("organization_id", sa.Uuid()),
            sa.column("title", sa.String()),
            sa.column("number", sa.String()),
            sa.column("sector_id", sa.Uuid()),
            sa.column("project_region_id", sa.Uuid()),
            sa.column("requested_amount", sa.BigInteger()),
            sa.column("new_jobs_count", sa.Integer()),
            sa.column("investment_term_months", sa.Integer()),
            sa.column("decided_at", sa.DateTime(timezone=True)),
            sa.column("approved_amount", sa.BigInteger()),
            sa.column("approved_share_percent", sa.Float()),
        )
    ).all()
    projects = sa.table(
        "portfolio_projects",
        sa.column("id", sa.Uuid()),
        sa.column("application_id", sa.Uuid()),
        sa.column("organization_id", sa.Uuid()),
        sa.column("title", sa.String()),
        sa.column("sector_id", sa.Uuid()),
        sa.column("region_id", sa.Uuid()),
        sa.column("status", sa.String()),
        sa.column("invested_amount", sa.BigInteger()),
        sa.column("fund_share_percent", sa.Float()),
        sa.column("planned_jobs", sa.Integer()),
        sa.column("investment_date", sa.Date()),
        sa.column("planned_exit_date", sa.Date()),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    now = datetime.now(UTC)
    for row in rows:
        decided = row.decided_at if isinstance(row.decided_at, datetime) else now
        start = decided.date()
        op.execute(
            projects.insert().values(
                id=uuid.uuid4(),
                application_id=row.id,
                organization_id=row.organization_id,
                title=row.title or row.number or "",
                sector_id=row.sector_id,
                region_id=row.project_region_id,
                status="active",
                invested_amount=row.approved_amount or row.requested_amount or 0,
                fund_share_percent=row.approved_share_percent or 0.0,
                planned_jobs=row.new_jobs_count or 0,
                investment_date=start,
                planned_exit_date=_add_months(start, row.investment_term_months or 0),
                created_at=now,
                updated_at=now,
            )
        )


def downgrade() -> None:
    op.drop_table("portfolio_metrics")
    op.drop_table("portfolio_projects")
