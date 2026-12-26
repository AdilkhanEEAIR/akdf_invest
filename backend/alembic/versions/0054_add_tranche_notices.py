from collections.abc import Sequence

from alembic import op

revision: str = "0054"
down_revision: str | None = "0053"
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
)
ADDED = (
    "tranche.requested",
    "tranche.approved",
    "tranche.rejected",
    "tranche.paid",
)


def replace_check(values: Sequence[str]) -> None:
    allowed = ", ".join(f"'{value}'" for value in values)
    with op.batch_alter_table("notifications", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_notifications_type"), type_="check")
        batch_op.create_check_constraint("type", f"type IN ({allowed})")


def upgrade() -> None:
    replace_check((*BEFORE, *ADDED))


def downgrade() -> None:
    op.execute(
        "DELETE FROM notifications WHERE type IN "
        "('tranche.requested', 'tranche.approved', "
        "'tranche.rejected', 'tranche.paid')"
    )
    replace_check(BEFORE)
