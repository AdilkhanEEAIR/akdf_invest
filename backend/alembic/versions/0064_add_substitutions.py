from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0064"
down_revision: str | None = "0063"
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
)
ADDED = ("substitution.set",)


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
        "substitutions",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("substitute_id", sa.Uuid(), nullable=False),
        sa.Column("starts_on", sa.Date(), nullable=False),
        sa.Column("ends_on", sa.Date(), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_by_id", sa.Uuid(), nullable=False),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("ends_on >= starts_on", name=op.f("ck_substitutions_period")),
        sa.CheckConstraint("user_id <> substitute_id", name=op.f("ck_substitutions_not_self")),
        sa.ForeignKeyConstraint(
            ["created_by_id"], ["users.id"], name=op.f("fk_substitutions_created_by_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["substitute_id"], ["users.id"], name=op.f("fk_substitutions_substitute_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_substitutions_user_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_substitutions")),
    )
    op.create_index(op.f("ix_substitutions_user_id"), "substitutions", ["user_id"])
    op.create_index(op.f("ix_substitutions_substitute_id"), "substitutions", ["substitute_id"])
    with op.batch_alter_table("contract_approvals", schema=None) as batch_op:
        batch_op.add_column(sa.Column("decided_by_id", sa.Uuid(), nullable=True))
        batch_op.create_foreign_key(
            batch_op.f("fk_contract_approvals_decided_by_id_users"),
            "users",
            ["decided_by_id"],
            ["id"],
        )
    op.execute(
        "UPDATE contract_approvals SET decided_by_id = approver_id WHERE decided_at IS NOT NULL"
    )


def downgrade() -> None:
    with op.batch_alter_table("contract_approvals", schema=None) as batch_op:
        batch_op.drop_constraint(
            batch_op.f("fk_contract_approvals_decided_by_id_users"), type_="foreignkey"
        )
        batch_op.drop_column("decided_by_id")
    op.drop_index(op.f("ix_substitutions_substitute_id"), table_name="substitutions")
    op.drop_index(op.f("ix_substitutions_user_id"), table_name="substitutions")
    op.drop_table("substitutions")
    remove_added()
    replace_check(BEFORE)
