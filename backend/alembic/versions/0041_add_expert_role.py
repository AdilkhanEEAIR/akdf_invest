from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0041"
down_revision: str | None = "0040"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ROLES = ("applicant", "analyst", "board", "admin")


def allowed(values: Sequence[str]) -> str:
    return ", ".join(f"'{value}'" for value in values)


def upgrade() -> None:
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.add_column(sa.Column("expertise", sa.String(length=20), nullable=True))
        batch_op.drop_constraint(op.f("ck_users_role"), type_="check")
        batch_op.create_check_constraint("role", f"role IN ({allowed((*ROLES, 'expert'))})")
        batch_op.create_check_constraint(
            "expertise", f"expertise IN ({allowed(('legal', 'risk', 'valuation'))})"
        )


def downgrade() -> None:
    op.execute("UPDATE users SET role = 'analyst', is_active = false WHERE role = 'expert'")
    with op.batch_alter_table("users", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_users_expertise"), type_="check")
        batch_op.drop_constraint(op.f("ck_users_role"), type_="check")
        batch_op.create_check_constraint("role", f"role IN ({allowed(ROLES)})")
        batch_op.drop_column("expertise")
