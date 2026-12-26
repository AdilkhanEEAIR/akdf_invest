from collections.abc import Sequence
from uuid import uuid4

import sqlalchemy as sa
from alembic import op

revision: str = "0045"
down_revision: str | None = "0044"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "organization_accounts",
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("position_no", sa.Integer(), nullable=False),
        sa.Column("bank", sa.String(length=150), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("last_digits", sa.String(length=4), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint(
            "currency IN ('KGS', 'USD', 'EUR', 'RUB', 'AZN')",
            name=op.f("ck_organization_accounts_currency"),
        ),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name=op.f("fk_organization_accounts_organization_id_organizations"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_organization_accounts")),
    )
    with op.batch_alter_table("organization_accounts", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_organization_accounts_organization_id"),
            ["organization_id"],
            unique=False,
        )

    op.create_table(
        "organization_people",
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("position_no", sa.Integer(), nullable=False),
        sa.Column("full_name", sa.String(length=200), nullable=False),
        sa.Column("share_percent", sa.Numeric(precision=5, scale=2), nullable=True),
        sa.Column("position", sa.String(length=100), nullable=True),
        sa.Column("is_beneficiary", sa.Boolean(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.CheckConstraint(
            "kind IN ('founder', 'manager')", name=op.f("ck_organization_people_kind")
        ),
        sa.CheckConstraint(
            "share_percent > 0 AND share_percent <= 100",
            name=op.f("ck_organization_people_share_percent"),
        ),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name=op.f("fk_organization_people_organization_id_organizations"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_organization_people")),
    )
    with op.batch_alter_table("organization_people", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_organization_people_organization_id"), ["organization_id"], unique=False
        )

    _add_directors()


def _add_directors() -> None:
    connection = op.get_bind()
    organizations = sa.table(
        "organizations", sa.column("id", sa.Uuid()), sa.column("director_full_name", sa.String())
    )
    people = sa.table(
        "organization_people",
        sa.column("id", sa.Uuid()),
        sa.column("organization_id", sa.Uuid()),
        sa.column("kind", sa.String()),
        sa.column("position_no", sa.Integer()),
        sa.column("full_name", sa.String()),
        sa.column("is_beneficiary", sa.Boolean()),
    )
    rows = [
        {
            "id": uuid4(),
            "organization_id": organization_id,
            "kind": "manager",
            "position_no": 1,
            "full_name": name,
            "is_beneficiary": False,
        }
        for organization_id, name in connection.execute(sa.select(organizations))
    ]
    if rows:
        connection.execute(sa.insert(people), rows)


def downgrade() -> None:
    with op.batch_alter_table("organization_people", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_organization_people_organization_id"))

    op.drop_table("organization_people")
    with op.batch_alter_table("organization_accounts", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_organization_accounts_organization_id"))

    op.drop_table("organization_accounts")
