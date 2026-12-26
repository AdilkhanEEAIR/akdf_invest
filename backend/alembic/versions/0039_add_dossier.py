from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0039"
down_revision: str | None = "0038"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

BEFORE = ("excel_export", "memorandum", "presentation", "board_protocol")
ADDED = "dossier"


def replace_check(values: Sequence[str]) -> None:
    allowed = ", ".join(f"'{value}'" for value in values)
    with op.batch_alter_table("generated_reports", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_generated_reports_kind"), type_="check")
        batch_op.create_check_constraint("kind", f"kind IN ({allowed})")


def upgrade() -> None:
    replace_check((*BEFORE, ADDED))


def downgrade() -> None:
    reports = sa.table("generated_reports", sa.column("kind", sa.String()))
    op.execute(sa.delete(reports).where(reports.c.kind == ADDED))
    replace_check(BEFORE)
