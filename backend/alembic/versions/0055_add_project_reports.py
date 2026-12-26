from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0055"
down_revision: str | None = "0054"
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
    "question.answered",
    "expert.requested",
    "expert.submitted",
    "meeting.planned",
    "meeting.cancelled",
    "obligation.due_soon",
    "obligation.overdue",
    "obligation.submitted",
    "obligation.returned",
    "contract.approval_requested",
    "contract.returned",
    "contract.approved",
    "tranche.requested",
    "tranche.approved",
    "tranche.rejected",
    "tranche.paid",
)
ADDED = (
    "project_report.due",
    "project_report.overdue",
    "project_report.submitted",
    "project_report.accepted",
    "project_report.returned",
)


def replace_check(values: Sequence[str]) -> None:
    allowed = ", ".join(f"'{value}'" for value in values)
    with op.batch_alter_table("notifications", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_notifications_type"), type_="check")
        batch_op.create_check_constraint("type", f"type IN ({allowed})")


def upgrade() -> None:
    replace_check((*BEFORE, *ADDED))
    op.create_table(
        "project_reports",
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("period", sa.String(length=7), nullable=False),
        sa.Column("due_on", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=10), nullable=False),
        sa.Column("revenue", sa.BigInteger(), nullable=True),
        sa.Column("net_profit", sa.BigInteger(), nullable=True),
        sa.Column("jobs", sa.BigInteger(), nullable=True),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("file_id", sa.Uuid(), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("checked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("checked_by_id", sa.Uuid(), nullable=True),
        sa.Column("overdue_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('due', 'submitted', 'accepted', 'returned')",
            name=op.f("ck_project_reports_status"),
        ),
        sa.ForeignKeyConstraint(
            ["checked_by_id"], ["users.id"], name=op.f("fk_project_reports_checked_by_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["file_id"], ["project_files.id"], name=op.f("fk_project_reports_file_id_project_files")
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["portfolio_projects.id"],
            name=op.f("fk_project_reports_project_id_portfolio_projects"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_project_reports")),
        sa.UniqueConstraint("project_id", "period", name=op.f("uq_project_reports_project_id")),
    )


def downgrade() -> None:
    op.execute(
        "DELETE FROM notifications WHERE type IN "
        "('project_report.due', 'project_report.overdue', "
        "'project_report.submitted', 'project_report.accepted', "
        "'project_report.returned')"
    )
    replace_check(BEFORE)
    op.drop_table("project_reports")
