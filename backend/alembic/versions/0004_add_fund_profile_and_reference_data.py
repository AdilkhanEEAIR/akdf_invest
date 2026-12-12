import json
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import NAMESPACE_URL, UUID, uuid5

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


REFERENCE_DATA = Path(__file__).resolve().parents[1] / "data" / "0004_reference_data.json"


def stable_id(kind: str, code: str) -> UUID:
    return uuid5(NAMESPACE_URL, f"akdf-invest/{kind}/{code}")


def name_columns() -> list[sa.ColumnClause[str]]:
    return [sa.column(name, sa.String()) for name in ("code", "name_ru", "name_ky", "name_en")]


def time_columns() -> list[sa.ColumnClause[datetime]]:
    return [sa.column(name, sa.DateTime(timezone=True)) for name in ("created_at", "updated_at")]


def seed_reference_data() -> None:
    data: dict[str, Any] = json.loads(REFERENCE_DATA.read_text(encoding="utf-8"))
    now = datetime.now(UTC)
    stamps = {"created_at": now, "updated_at": now}
    regions = sa.table(
        "regions",
        sa.column("id", sa.Uuid()),
        *name_columns(),
        sa.column("latitude", sa.Double()),
        sa.column("longitude", sa.Double()),
        sa.column("is_active", sa.Boolean()),
        *time_columns(),
    )
    sectors = sa.table(
        "sectors",
        sa.column("id", sa.Uuid()),
        *name_columns(),
        sa.column("is_active", sa.Boolean()),
        *time_columns(),
    )
    profiles = sa.table(
        "fund_profiles",
        sa.column("id", sa.Uuid()),
        sa.column("code", sa.String()),
        sa.column("name", sa.String()),
        sa.column("is_active", sa.Boolean()),
        sa.column("version", sa.Integer()),
        sa.column("config", sa.JSON()),
        sa.column("rules_text", sa.JSON()),
        *time_columns(),
    )
    op.bulk_insert(
        regions,
        [
            {"id": stable_id("region", row["code"]), "is_active": True, **row, **stamps}
            for row in data["regions"]
        ],
    )
    op.bulk_insert(
        sectors,
        [
            {"id": stable_id("sector", row["code"]), "is_active": True, **row, **stamps}
            for row in data["sectors"]
        ],
    )
    profile = data["fund_profile"]
    op.bulk_insert(
        profiles,
        [
            {
                "id": stable_id("fund-profile", profile["code"]),
                "is_active": True,
                "version": 1,
                **profile,
                **stamps,
            }
        ],
    )


def upgrade() -> None:
    op.create_table(
        "regions",
        sa.Column("code", sa.String(length=50), nullable=False),
        sa.Column("name_ru", sa.String(length=150), nullable=False),
        sa.Column("name_ky", sa.String(length=150), nullable=False),
        sa.Column("name_en", sa.String(length=150), nullable=False),
        sa.Column("latitude", sa.Double(), nullable=False),
        sa.Column("longitude", sa.Double(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_regions")),
        sa.UniqueConstraint("code", name=op.f("uq_regions_code")),
    )
    op.create_table(
        "sectors",
        sa.Column("code", sa.String(length=50), nullable=False),
        sa.Column("name_ru", sa.String(length=150), nullable=False),
        sa.Column("name_ky", sa.String(length=150), nullable=False),
        sa.Column("name_en", sa.String(length=150), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_sectors")),
        sa.UniqueConstraint("code", name=op.f("uq_sectors_code")),
    )
    op.create_table(
        "fund_profiles",
        sa.Column("code", sa.String(length=50), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("config", sa.JSON(), nullable=False),
        sa.Column("rules_text", sa.JSON(), nullable=False),
        sa.Column("updated_by_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["updated_by_id"], ["users.id"], name=op.f("fk_fund_profiles_updated_by_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_fund_profiles")),
        sa.UniqueConstraint("code", name=op.f("uq_fund_profiles_code")),
    )
    seed_reference_data()
    with op.batch_alter_table("organizations", schema=None) as batch_op:
        batch_op.create_foreign_key(
            batch_op.f("fk_organizations_region_id_regions"), "regions", ["region_id"], ["id"]
        )


def downgrade() -> None:
    with op.batch_alter_table("organizations", schema=None) as batch_op:
        batch_op.drop_constraint(
            batch_op.f("fk_organizations_region_id_regions"), type_="foreignkey"
        )

    op.drop_table("fund_profiles")
    op.drop_table("sectors")
    op.drop_table("regions")
