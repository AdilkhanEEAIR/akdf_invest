from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0042"
down_revision: str | None = "0041"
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
)
ADDED = ("expert.requested", "expert.submitted")


def replace_check(values: Sequence[str]) -> None:
    allowed = ", ".join(f"'{value}'" for value in values)
    with op.batch_alter_table("notifications", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_notifications_type"), type_="check")
        batch_op.create_check_constraint("type", f"type IN ({allowed})")


def upgrade() -> None:
    op.create_table(
        "expert_opinions",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("expertise", sa.String(length=20), nullable=False),
        sa.Column("assigned_to_id", sa.Uuid(), nullable=False),
        sa.Column("requested_by_id", sa.Uuid(), nullable=False),
        sa.Column("question", sa.Text(), nullable=True),
        sa.Column("due_on", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=10), nullable=False),
        sa.Column("verdict", sa.String(length=20), nullable=True),
        sa.Column("body", sa.Text(), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "expertise IN ('legal', 'risk', 'valuation')", name=op.f("ck_expert_opinions_expertise")
        ),
        sa.CheckConstraint(
            "status IN ('requested', 'submitted')", name=op.f("ck_expert_opinions_status")
        ),
        sa.CheckConstraint(
            "verdict IN ('positive', 'with_remarks', 'negative')",
            name=op.f("ck_expert_opinions_verdict"),
        ),
        sa.CheckConstraint(
            "(status = 'submitted') = (verdict IS NOT NULL AND body IS NOT NULL"
            " AND submitted_at IS NOT NULL)",
            name=op.f("ck_expert_opinions_answer"),
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_expert_opinions_application_id_applications"),
        ),
        sa.ForeignKeyConstraint(
            ["assigned_to_id"], ["users.id"], name=op.f("fk_expert_opinions_assigned_to_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["requested_by_id"], ["users.id"], name=op.f("fk_expert_opinions_requested_by_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_expert_opinions")),
    )
    op.create_index(
        op.f("ix_expert_opinions_application_id"), "expert_opinions", ["application_id"]
    )
    op.create_index(
        op.f("ix_expert_opinions_assigned_to_id"), "expert_opinions", ["assigned_to_id"]
    )
    replace_check((*BEFORE, *ADDED))


def downgrade() -> None:
    op.execute("DELETE FROM notifications WHERE type IN ('expert.requested', 'expert.submitted')")
    replace_check(BEFORE)
    op.drop_table("expert_opinions")
