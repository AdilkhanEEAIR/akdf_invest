from collections.abc import Sequence

from alembic import op

revision: str = "0073"
down_revision: str | None = "0072"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE documents ADD COLUMN scan_status VARCHAR(10) DEFAULT 'off' NOT NULL "
        "CONSTRAINT ck_documents_scan_status "
        "CHECK (scan_status IN ('off', 'pending', 'clean', 'infected', 'failed'))"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE documents DROP COLUMN scan_status")
