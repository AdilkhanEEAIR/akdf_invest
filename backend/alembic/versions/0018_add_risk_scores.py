from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0018"
down_revision: str | None = "0017"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "risk_scores",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("risk_model_id", sa.Uuid(), nullable=False),
        sa.Column("score", sa.Double(), nullable=False),
        sa.Column("band", sa.String(length=10), nullable=False),
        sa.Column("base_value", sa.Double(), nullable=False),
        sa.Column("contributions", sa.JSON(), nullable=False),
        sa.Column("features", sa.JSON(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("band IN ('low', 'medium', 'high')", name=op.f("ck_risk_scores_band")),
        sa.CheckConstraint("score >= 0 AND score <= 1", name=op.f("ck_risk_scores_score_range")),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_risk_scores_application_id_applications"),
        ),
        sa.ForeignKeyConstraint(
            ["risk_model_id"],
            ["risk_models.id"],
            name=op.f("fk_risk_scores_risk_model_id_risk_models"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_risk_scores")),
    )
    with op.batch_alter_table("risk_scores", schema=None) as batch_op:
        batch_op.create_index(
            "ix_risk_scores_application_created", ["application_id", "created_at"], unique=False
        )


def downgrade() -> None:
    with op.batch_alter_table("risk_scores", schema=None) as batch_op:
        batch_op.drop_index("ix_risk_scores_application_created")

    op.drop_table("risk_scores")
