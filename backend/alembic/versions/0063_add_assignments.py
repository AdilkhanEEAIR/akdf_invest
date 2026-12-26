from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0063"
down_revision: str | None = "0062"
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
    "project_report.due",
    "project_report.overdue",
    "project_report.submitted",
    "project_report.accepted",
    "project_report.returned",
)
ADDED = (
    "assignment.given",
    "assignment.done",
    "assignment.accepted",
    "assignment.returned",
    "assignment.cancelled",
    "assignment.overdue",
)


def replace_check(values: Sequence[str]) -> None:
    allowed = ", ".join(f"'{value}'" for value in values)
    with op.batch_alter_table("notifications", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_notifications_type"), type_="check")
        batch_op.create_check_constraint("type", f"type IN ({allowed})")


def remove_added() -> None:
    notifications = sa.table("notifications", sa.column("type", sa.String()))
    op.execute(sa.delete(notifications).where(notifications.c.type.in_(ADDED)))


def upgrade() -> None:
    replace_check((*BEFORE, *ADDED))
    op.create_table(
        "assignments",
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("assignee_id", sa.Uuid(), nullable=False),
        sa.Column("text", sa.String(length=1000), nullable=False),
        sa.Column("due_on", sa.Date(), nullable=False),
        sa.Column("application_id", sa.Uuid(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("report", sa.Text(), nullable=True),
        sa.Column("done_by_id", sa.Uuid(), nullable=True),
        sa.Column("done_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("overdue_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("author_id <> assignee_id", name=op.f("ck_assignments_not_self")),
        sa.CheckConstraint(
            "status IN ('open', 'done', 'accepted', 'returned', 'cancelled')",
            name=op.f("ck_assignments_status"),
        ),
        sa.ForeignKeyConstraint(
            ["author_id"], ["users.id"], name=op.f("fk_assignments_author_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["assignee_id"], ["users.id"], name=op.f("fk_assignments_assignee_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_assignments_application_id_applications"),
        ),
        sa.ForeignKeyConstraint(
            ["done_by_id"], ["users.id"], name=op.f("fk_assignments_done_by_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_assignments")),
    )
    op.create_index(op.f("ix_assignments_author_id"), "assignments", ["author_id"])
    op.create_index(op.f("ix_assignments_assignee_id"), "assignments", ["assignee_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_assignments_assignee_id"), table_name="assignments")
    op.drop_index(op.f("ix_assignments_author_id"), table_name="assignments")
    op.drop_table("assignments")
    remove_added()
    replace_check(BEFORE)
