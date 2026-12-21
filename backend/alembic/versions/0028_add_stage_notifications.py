from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0028"
down_revision: str | None = "0027"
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
)
ADDED = ("application.stage_due_soon", "application.stage_overdue")


def condition(values: Sequence[str]) -> str:
    allowed = ", ".join(f"'{value}'" for value in values)
    return f"type IN ({allowed})"


def replace_check(values: Sequence[str]) -> None:
    with op.batch_alter_table("notifications", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_notifications_type"), type_="check")
        batch_op.create_check_constraint("type", condition(values))


def upgrade() -> None:
    replace_check((*BEFORE, *ADDED))


def downgrade() -> None:
    notifications = sa.table("notifications", sa.column("type", sa.String()))
    op.execute(sa.delete(notifications).where(notifications.c.type.in_(ADDED)))
    replace_check(BEFORE)
