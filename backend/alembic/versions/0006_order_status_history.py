from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def number_existing_entries() -> None:
    history = sa.table(
        "application_status_history",
        sa.column("id", sa.Uuid()),
        sa.column("application_id", sa.Uuid()),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("position", sa.Integer()),
    )
    connection = op.get_bind()
    rows = connection.execute(
        sa.select(history.c.id, history.c.application_id).order_by(
            history.c.application_id, history.c.created_at, history.c.id
        )
    )
    positions: dict[object, int] = {}
    for entry_id, application_id in rows.all():
        positions[application_id] = positions.get(application_id, 0) + 1
        connection.execute(
            sa.update(history)
            .where(history.c.id == entry_id)
            .values(position=positions[application_id])
        )


def upgrade() -> None:
    with op.batch_alter_table("application_status_history", schema=None) as batch_op:
        batch_op.add_column(sa.Column("position", sa.Integer(), nullable=True))
    number_existing_entries()
    with op.batch_alter_table("application_status_history", schema=None) as batch_op:
        batch_op.alter_column("position", existing_type=sa.Integer(), nullable=False)
        batch_op.create_unique_constraint(
            "uq_application_status_history_position", ["application_id", "position"]
        )


def downgrade() -> None:
    with op.batch_alter_table("application_status_history", schema=None) as batch_op:
        batch_op.drop_constraint("uq_application_status_history_position", type_="unique")
        batch_op.drop_column("position")
