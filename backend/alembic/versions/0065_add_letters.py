from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0065"
down_revision: str | None = "0064"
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
)
ADDED = ("letter.registered",)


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
        "letter_number_counters",
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("direction", sa.String(length=10), nullable=False),
        sa.Column("last", sa.Integer(), nullable=False),
        sa.CheckConstraint(
            "direction IN ('incoming', 'outgoing')",
            name=op.f("ck_letter_number_counters_direction"),
        ),
        sa.PrimaryKeyConstraint("year", "direction", name=op.f("pk_letter_number_counters")),
    )
    op.create_table(
        "letters",
        sa.Column("direction", sa.String(length=10), nullable=False),
        sa.Column("number", sa.String(length=20), nullable=True),
        sa.Column("registered_on", sa.Date(), nullable=True),
        sa.Column("their_number", sa.String(length=60), nullable=True),
        sa.Column("their_date", sa.Date(), nullable=True),
        sa.Column("counterparty", sa.String(length=300), nullable=False),
        sa.Column("subject", sa.String(length=300), nullable=False),
        sa.Column("body", sa.Text(), nullable=True),
        sa.Column("file_key", sa.String(length=200), nullable=True),
        sa.Column("file_name", sa.String(length=255), nullable=True),
        sa.Column("file_mime", sa.String(length=100), nullable=True),
        sa.Column("application_id", sa.Uuid(), nullable=True),
        sa.Column("reply_to_id", sa.Uuid(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_by_id", sa.Uuid(), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "direction IN ('incoming', 'outgoing')", name=op.f("ck_letters_direction")
        ),
        sa.CheckConstraint(
            "status IN ('registered', 'in_work', 'done', 'filed', 'draft', "
            "'on_approval', 'approved', 'sent', 'cancelled')",
            name=op.f("ck_letters_status"),
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_letters_application_id_applications"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_id"], ["users.id"], name=op.f("fk_letters_created_by_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["reply_to_id"], ["letters.id"], name=op.f("fk_letters_reply_to_id_letters")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_letters")),
        sa.UniqueConstraint("number", name=op.f("uq_letters_number")),
    )
    for column in ("direction", "reply_to_id", "status"):
        op.create_index(op.f(f"ix_letters_{column}"), "letters", [column])


def downgrade() -> None:
    op.drop_table("letters")
    op.drop_table("letter_number_counters")
    remove_added()
    replace_check(BEFORE)
