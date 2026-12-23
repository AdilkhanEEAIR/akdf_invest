from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0030"
down_revision: str | None = "0029"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PROPOSAL_COLUMNS = ("proposed_amount", "proposed_share_percent", "proposed_rationale")


def upgrade() -> None:
    op.create_table(
        "voting_rounds",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("opened_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("result", sa.String(length=20), nullable=True),
        sa.Column("quorum", sa.Integer(), nullable=False),
        sa.Column("members", sa.JSON(), nullable=False),
        sa.Column("proposal", sa.JSON(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint(
            "result IN ('approved', 'rejected', 'returned', 'no_quorum', 'withdrawn')",
            name=op.f("ck_voting_rounds_result"),
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_voting_rounds_application_id_applications"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_voting_rounds")),
        sa.UniqueConstraint(
            "application_id", "position", name=op.f("uq_voting_rounds_application_id")
        ),
    )
    op.create_table(
        "votes",
        sa.Column("round_id", sa.Uuid(), nullable=False),
        sa.Column("voter_id", sa.Uuid(), nullable=False),
        sa.Column("choice", sa.String(length=10), nullable=False),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "choice IN ('for', 'against', 'abstain', 'recused')", name=op.f("ck_votes_choice")
        ),
        sa.ForeignKeyConstraint(
            ["round_id"], ["voting_rounds.id"], name=op.f("fk_votes_round_id_voting_rounds")
        ),
        sa.ForeignKeyConstraint(["voter_id"], ["users.id"], name=op.f("fk_votes_voter_id_users")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_votes")),
        sa.UniqueConstraint("round_id", "voter_id", name=op.f("uq_votes_round_id")),
    )
    op.add_column("conclusions", sa.Column("proposed_amount", sa.BigInteger(), nullable=True))
    op.add_column("conclusions", sa.Column("proposed_share_percent", sa.Double(), nullable=True))
    op.add_column("conclusions", sa.Column("proposed_rationale", sa.Text(), nullable=True))
    with op.batch_alter_table("decisions", schema=None) as batch_op:
        batch_op.alter_column("decided_by_id", existing_type=sa.Uuid(), nullable=True)
        batch_op.alter_column("rationale", existing_type=sa.Text(), nullable=True)
        batch_op.add_column(sa.Column("voting_round_id", sa.Uuid(), nullable=True))
        batch_op.create_foreign_key(
            batch_op.f("fk_decisions_voting_round_id_voting_rounds"),
            "voting_rounds",
            ["voting_round_id"],
            ["id"],
        )


def fill_single_author() -> None:
    connection = op.get_bind()
    decisions = sa.table(
        "decisions",
        sa.column("id", sa.Uuid()),
        sa.column("application_id", sa.Uuid()),
        sa.column("decided_by_id", sa.Uuid()),
        sa.column("rationale", sa.Text()),
        sa.column("voting_round_id", sa.Uuid()),
    )
    votes = sa.table(
        "votes",
        sa.column("round_id", sa.Uuid()),
        sa.column("voter_id", sa.Uuid()),
        sa.column("created_at", sa.DateTime(timezone=True)),
    )
    rows = connection.execute(
        sa.select(decisions.c.id, decisions.c.voting_round_id, decisions.c.rationale).where(
            decisions.c.voting_round_id.is_not(None)
        )
    ).all()
    for decision_id, round_id, rationale in rows:
        last = connection.execute(
            sa.select(votes.c.voter_id)
            .where(votes.c.round_id == round_id)
            .order_by(votes.c.created_at.desc())
        ).first()
        connection.execute(
            sa.update(decisions)
            .where(decisions.c.id == decision_id)
            .values(
                decided_by_id=last[0] if last else None,
                rationale=rationale or "Решение принято голосованием правления.",
            )
        )


def downgrade() -> None:
    fill_single_author()
    with op.batch_alter_table("decisions", schema=None) as batch_op:
        batch_op.drop_constraint(
            batch_op.f("fk_decisions_voting_round_id_voting_rounds"), type_="foreignkey"
        )
        batch_op.drop_column("voting_round_id")
        batch_op.alter_column("rationale", existing_type=sa.Text(), nullable=False)
        batch_op.alter_column("decided_by_id", existing_type=sa.Uuid(), nullable=False)
    for column in PROPOSAL_COLUMNS:
        op.execute(sa.text(f"ALTER TABLE conclusions DROP COLUMN {column}"))
    op.drop_table("votes")
    op.drop_table("voting_rounds")
