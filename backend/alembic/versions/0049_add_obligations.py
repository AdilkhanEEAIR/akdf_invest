from collections.abc import Sequence
from uuid import uuid4

import sqlalchemy as sa
from alembic import op

revision: str = "0049"
down_revision: str | None = "0048"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _conditions_become_obligations() -> None:
    connection = op.get_bind()
    projects = sa.table(
        "portfolio_projects",
        sa.column("id", sa.Uuid()),
        sa.column("application_id", sa.Uuid()),
        sa.column("created_at", sa.DateTime(timezone=True)),
    )
    decisions = sa.table(
        "decisions", sa.column("application_id", sa.Uuid()), sa.column("conditions", sa.Text())
    )
    obligations = sa.table(
        "obligations",
        sa.column("id", sa.Uuid()),
        sa.column("project_id", sa.Uuid()),
        sa.column("title", sa.String()),
        sa.column("kind", sa.String()),
        sa.column("status", sa.String()),
        sa.column("created_at", sa.DateTime(timezone=True)),
    )
    found = connection.execute(
        sa.select(projects.c.id, projects.c.created_at, decisions.c.conditions)
        .join(decisions, decisions.c.application_id == projects.c.application_id)
        .where(decisions.c.conditions.is_not(None))
    ).all()
    rows = [
        {
            "id": uuid4(),
            "project_id": project_id,
            "title": title[:500],
            "kind": "before_funding",
            "status": "open",
            "created_at": created_at,
        }
        for project_id, created_at, conditions in found
        for line in conditions.splitlines()
        if (title := line.strip(" \t-–—•;"))
    ]
    if rows:
        connection.execute(sa.insert(obligations), rows)


def upgrade() -> None:
    op.create_table(
        "project_files",
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("mime_type", sa.String(length=100), nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("storage_key", sa.String(length=100), nullable=False),
        sa.Column("uploaded_by_id", sa.Uuid(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["portfolio_projects.id"],
            name=op.f("fk_project_files_project_id_portfolio_projects"),
        ),
        sa.ForeignKeyConstraint(
            ["uploaded_by_id"], ["users.id"], name=op.f("fk_project_files_uploaded_by_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_project_files")),
    )
    with op.batch_alter_table("project_files", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_project_files_project_id"), ["project_id"], unique=False
        )

    op.create_table(
        "obligations",
        sa.Column("project_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=500), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("period", sa.String(length=10), nullable=True),
        sa.Column("due_on", sa.Date(), nullable=True),
        sa.Column("status", sa.String(length=10), nullable=False),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("file_id", sa.Uuid(), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("checked_by_id", sa.Uuid(), nullable=True),
        sa.Column("warned_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("overdue_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "(kind = 'recurring') = (period IS NOT NULL) "
            "AND (period IS NULL OR period IN ('quarter', 'year'))",
            name=op.f("ck_obligations_period"),
        ),
        sa.CheckConstraint(
            "kind IN ('before_funding', 'one_time', 'recurring')", name=op.f("ck_obligations_kind")
        ),
        sa.CheckConstraint(
            "status IN ('open', 'submitted', 'fulfilled', 'breached', 'waived')",
            name=op.f("ck_obligations_status"),
        ),
        sa.ForeignKeyConstraint(
            ["checked_by_id"], ["users.id"], name=op.f("fk_obligations_checked_by_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["file_id"], ["project_files.id"], name=op.f("fk_obligations_file_id_project_files")
        ),
        sa.ForeignKeyConstraint(
            ["project_id"],
            ["portfolio_projects.id"],
            name=op.f("fk_obligations_project_id_portfolio_projects"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_obligations")),
    )
    with op.batch_alter_table("obligations", schema=None) as batch_op:
        batch_op.create_index(
            "ix_obligations_project_status", ["project_id", "status"], unique=False
        )
    _conditions_become_obligations()


def downgrade() -> None:
    with op.batch_alter_table("obligations", schema=None) as batch_op:
        batch_op.drop_index("ix_obligations_project_status")

    op.drop_table("obligations")
    with op.batch_alter_table("project_files", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_project_files_project_id"))

    op.drop_table("project_files")
