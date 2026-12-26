from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0067"
down_revision: str | None = "0066"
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
    "assignment.given",
    "assignment.done",
    "assignment.accepted",
    "assignment.returned",
    "assignment.cancelled",
    "assignment.overdue",
    "substitution.set",
    "letter.registered",
)
ADDED = (
    "letter.approval_requested",
    "letter.returned",
    "letter.approved",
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
        "letter_approvals",
        sa.Column("letter_id", sa.Uuid(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("approver_id", sa.Uuid(), nullable=False),
        sa.Column("decided_by_id", sa.Uuid(), nullable=True),
        sa.Column("decision", sa.String(length=10), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint(
            "decision IN ('pending', 'approved', 'returned')",
            name=op.f("ck_letter_approvals_decision"),
        ),
        sa.ForeignKeyConstraint(
            ["approver_id"], ["users.id"], name=op.f("fk_letter_approvals_approver_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["decided_by_id"], ["users.id"], name=op.f("fk_letter_approvals_decided_by_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["letter_id"], ["letters.id"], name=op.f("fk_letter_approvals_letter_id_letters")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_letter_approvals")),
        sa.UniqueConstraint(
            "letter_id", "revision", "position", name=op.f("uq_letter_approvals_letter_id")
        ),
    )
    op.create_index(op.f("ix_letter_approvals_approver_id"), "letter_approvals", ["approver_id"])


def downgrade() -> None:
    op.drop_table("letter_approvals")
    remove_added()
    replace_check(BEFORE)
