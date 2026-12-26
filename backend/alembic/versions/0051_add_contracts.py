from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0051"
down_revision: str | None = "0050"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "contracts",
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("version_no", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("terms", sa.JSON(), nullable=False),
        sa.Column("file_key", sa.String(length=100), nullable=False),
        sa.Column("signed_on", sa.Date(), nullable=True),
        sa.Column("scan_key", sa.String(length=100), nullable=True),
        sa.Column("scan_mime", sa.String(length=100), nullable=True),
        sa.Column("created_by_id", sa.Uuid(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "(status = 'signed') = (signed_on IS NOT NULL AND scan_key IS NOT NULL)",
            name=op.f("ck_contracts_signed"),
        ),
        sa.CheckConstraint(
            "kind IN ('investment', 'shareholders')", name=op.f("ck_contracts_kind")
        ),
        sa.CheckConstraint(
            "status IN ('draft', 'on_approval', 'approved', 'signed', 'cancelled')",
            name=op.f("ck_contracts_status"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_id"], ["users.id"], name=op.f("fk_contracts_created_by_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["portfolio_projects.id"],
            name=op.f("fk_contracts_project_id_portfolio_projects"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_contracts")),
        sa.UniqueConstraint(
            "project_id", "kind", "version_no", name=op.f("uq_contracts_project_id")
        ),
    )
    op.create_table(
        "contract_approvals",
        sa.Column("contract_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("approver_id", sa.Uuid(), nullable=False),
        sa.Column("decision", sa.String(length=10), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint(
            "decision IN ('pending', 'approved', 'returned')",
            name=op.f("ck_contract_approvals_decision"),
        ),
        sa.ForeignKeyConstraint(
            ["approver_id"], ["users.id"], name=op.f("fk_contract_approvals_approver_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["contract_id"],
            ["contracts.id"],
            name=op.f("fk_contract_approvals_contract_id_contracts"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_contract_approvals")),
        sa.UniqueConstraint(
            "contract_id", "position", name=op.f("uq_contract_approvals_contract_id")
        ),
    )
    with op.batch_alter_table("contract_approvals", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_contract_approvals_approver_id"), ["approver_id"], unique=False
        )


def downgrade() -> None:
    with op.batch_alter_table("contract_approvals", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_contract_approvals_approver_id"))

    op.drop_table("contract_approvals")
    op.drop_table("contracts")
