import re
from collections.abc import Sequence
from datetime import UTC, datetime
from uuid import UUID, uuid4

import sqlalchemy as sa
from alembic import op

revision: str = "0069"
down_revision: str | None = "0068"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

WORD = re.compile(r"[^\W_]+(?:-[^\W_]+)*")
LEGAL_FORMS = frozenset(
    {"осоо", "ооо", "оао", "зао", "ао", "ип", "чп", "кх", "жчк", "аак", "жаак", "ltd", "llc", "jsc"}
)


def words(name: str) -> list[str]:
    return WORD.findall(name.casefold().replace("ё", "е"))


def name_key(name: str) -> str:
    found = words(name)
    return " ".join(sorted([word for word in found if word not in LEGAL_FORMS] or found))


def upgrade() -> None:
    op.create_table(
        "counterparties",
        sa.Column("kind", sa.String(length=10), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("name_key", sa.String(length=200), nullable=False),
        sa.Column("inn", sa.String(length=14), nullable=True),
        sa.Column("organization_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("kind IN ('person', 'company')", name=op.f("ck_counterparties_kind")),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name=op.f("fk_counterparties_organization_id_organizations"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_counterparties")),
        sa.UniqueConstraint("inn", name=op.f("uq_counterparties_inn")),
        sa.UniqueConstraint("organization_id", name=op.f("uq_counterparties_organization_id")),
    )
    op.create_index(op.f("ix_counterparties_name_key"), "counterparties", ["name_key"])
    op.create_table(
        "counterparty_links",
        sa.Column("counterparty_id", sa.Uuid(), nullable=False),
        sa.Column("company_id", sa.Uuid(), nullable=False),
        sa.Column("relation", sa.String(length=10), nullable=False),
        sa.Column("detail", sa.String(length=300), nullable=True),
        sa.Column("source", sa.String(length=10), nullable=False),
        sa.Column("created_by_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "relation IN ('founder', 'manager', 'director', 'relative', 'affiliate')",
            name=op.f("ck_counterparty_links_relation"),
        ),
        sa.CheckConstraint(
            "source IN ('profile', 'manual')", name=op.f("ck_counterparty_links_source")
        ),
        sa.ForeignKeyConstraint(
            ["counterparty_id"],
            ["counterparties.id"],
            name=op.f("fk_counterparty_links_counterparty_id_counterparties"),
        ),
        sa.ForeignKeyConstraint(
            ["company_id"],
            ["counterparties.id"],
            name=op.f("fk_counterparty_links_company_id_counterparties"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_id"],
            ["users.id"],
            name=op.f("fk_counterparty_links_created_by_id_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_counterparty_links")),
        sa.UniqueConstraint(
            "counterparty_id",
            "company_id",
            "relation",
            name=op.f("uq_counterparty_links_counterparty_id"),
        ),
    )
    op.create_index(op.f("ix_counterparty_links_company_id"), "counterparty_links", ["company_id"])
    op.create_table(
        "counterparty_matches",
        sa.Column("first_id", sa.Uuid(), nullable=False),
        sa.Column("second_id", sa.Uuid(), nullable=False),
        sa.Column("is_same", sa.Boolean(), nullable=False),
        sa.Column("decided_by_id", sa.Uuid(), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(
            ["first_id"],
            ["counterparties.id"],
            name=op.f("fk_counterparty_matches_first_id_counterparties"),
        ),
        sa.ForeignKeyConstraint(
            ["second_id"],
            ["counterparties.id"],
            name=op.f("fk_counterparty_matches_second_id_counterparties"),
        ),
        sa.ForeignKeyConstraint(
            ["decided_by_id"],
            ["users.id"],
            name=op.f("fk_counterparty_matches_decided_by_id_users"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_counterparty_matches")),
        sa.UniqueConstraint("first_id", "second_id", name=op.f("uq_counterparty_matches_first_id")),
    )
    op.create_index(
        op.f("ix_counterparty_matches_second_id"), "counterparty_matches", ["second_id"]
    )
    collect_submitted()


def collect_submitted() -> None:
    applications = sa.table(
        "applications",
        sa.column("organization_id", sa.Uuid()),
        sa.column("company_snapshot", sa.JSON()),
        sa.column("submitted_at", sa.DateTime(timezone=True)),
    )
    parties = sa.table(
        "counterparties",
        sa.column("id", sa.Uuid()),
        sa.column("kind", sa.String()),
        sa.column("name", sa.String()),
        sa.column("name_key", sa.String()),
        sa.column("inn", sa.String()),
        sa.column("organization_id", sa.Uuid()),
        sa.column("created_at", sa.DateTime(timezone=True)),
    )
    links = sa.table(
        "counterparty_links",
        sa.column("id", sa.Uuid()),
        sa.column("counterparty_id", sa.Uuid()),
        sa.column("company_id", sa.Uuid()),
        sa.column("relation", sa.String()),
        sa.column("detail", sa.String()),
        sa.column("source", sa.String()),
        sa.column("created_at", sa.DateTime(timezone=True)),
    )
    now = datetime.now(UTC)
    latest = {
        row.organization_id: row.company_snapshot
        for row in op.get_bind().execute(
            sa.select(applications.c.organization_id, applications.c.company_snapshot)
            .where(applications.c.submitted_at.is_not(None))
            .order_by(applications.c.submitted_at)
        )
        if row.company_snapshot
    }
    for organization_id, snapshot in latest.items():
        company_id = uuid4()
        op.execute(
            sa.insert(parties).values(
                id=company_id,
                kind="company",
                name=snapshot["legal_name"],
                name_key=name_key(snapshot["legal_name"]),
                inn=snapshot["inn"],
                organization_id=organization_id,
                created_at=now,
            )
        )
        people: dict[str, UUID] = {}
        for (key, relation), (name, detail) in members(snapshot).items():
            if key not in people:
                people[key] = uuid4()
                is_company = not LEGAL_FORMS.isdisjoint(words(name))
                op.execute(
                    sa.insert(parties).values(
                        id=people[key],
                        kind="company" if is_company else "person",
                        name=name,
                        name_key=key,
                        created_at=now,
                    )
                )
            op.execute(
                sa.insert(links).values(
                    id=uuid4(),
                    counterparty_id=people[key],
                    company_id=company_id,
                    relation=relation,
                    detail=detail,
                    source="profile",
                    created_at=now,
                )
            )


def members(snapshot: dict[str, object]) -> dict[tuple[str, str], tuple[str, str | None]]:
    found: dict[tuple[str, str], tuple[str, str | None]] = {}
    founders, managers = snapshot.get("founders"), snapshot.get("managers")
    for item in founders if isinstance(founders, list) else []:
        name = item["full_name"]
        found.setdefault((name_key(name), "founder"), (name, f"{item['share_percent']:g}%"))
    for item in managers if isinstance(managers, list) else []:
        name = item["full_name"]
        found.setdefault((name_key(name), "manager"), (name, item.get("position")))
    director = snapshot.get("director_full_name")
    if isinstance(director, str) and director:
        found.setdefault((name_key(director), "director"), (director, None))
    return found


def downgrade() -> None:
    op.drop_table("counterparty_matches")
    op.drop_table("counterparty_links")
    op.drop_table("counterparties")
