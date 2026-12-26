import uuid
from collections.abc import Sequence
from datetime import UTC, datetime

import sqlalchemy as sa
from alembic import op

revision: str = "0046"
down_revision: str | None = "0045"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


items = sa.table(
    "document_items", sa.column("id", sa.Uuid()), sa.column("requirement_id", sa.Uuid())
)
documents = sa.table("documents", sa.column("item_id", sa.Uuid()))
requirements = sa.table(
    "document_requirements",
    sa.column("id", sa.Uuid()),
    sa.column("code", sa.String()),
    sa.column("group_code", sa.String()),
    sa.column("name_ru", sa.String()),
    sa.column("name_ky", sa.String()),
    sa.column("name_en", sa.String()),
    sa.column("hint_ru", sa.String()),
    sa.column("hint_ky", sa.String()),
    sa.column("hint_en", sa.String()),
    sa.column("kind", sa.String()),
    sa.column("required_for", sa.String()),
    sa.column("extensions", sa.JSON()),
    sa.column("position", sa.Integer()),
    sa.column("is_active", sa.Boolean()),
    sa.column("walk_in_only", sa.Boolean()),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("updated_at", sa.DateTime(timezone=True)),
)
PAPER_CONSENT: dict[str, object] = {
    "code": "paper_consent",
    "group_code": "application",
    "name_ru": "Скан согласия, подписанного на бумаге",
    "name_ky": "Кагазга кол коюлган макулдуктун сканы",
    "name_en": "Scan of the consent signed on paper",
    "hint_ru": "Только для заявок, которые вносит сотрудник фонда. Без скана заявку не подать.",
    "hint_ky": "Фонддун кызматкери киргизген өтүнмөлөр үчүн гана. Скансыз өтүнмө берилбейт.",
    "hint_en": "Only for applications entered by fund staff. Required to submit.",
    "kind": "other",
    "required_for": "submission",
    "extensions": ["pdf"],
    "position": 1,
    "is_active": True,
    "walk_in_only": True,
}


def upgrade() -> None:
    op.create_table(
        "company_invites",
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by_id", sa.Uuid(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["created_by_id"], ["users.id"], name=op.f("fk_company_invites_created_by_id_users")
        ),
        sa.ForeignKeyConstraint(
            ["organization_id"],
            ["organizations.id"],
            name=op.f("fk_company_invites_organization_id_organizations"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_company_invites")),
        sa.UniqueConstraint("token_hash", name=op.f("uq_company_invites_token_hash")),
    )
    with op.batch_alter_table("company_invites", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_company_invites_organization_id"), ["organization_id"], unique=False
        )

    with op.batch_alter_table("applications", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("source", sa.String(length=10), server_default="online", nullable=False)
        )
        batch_op.create_check_constraint(
            op.f("ck_applications_source"), "source IN ('online', 'walk_in')"
        )

    with op.batch_alter_table("document_requirements", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("walk_in_only", sa.Boolean(), server_default=sa.false(), nullable=False)
        )

    now = datetime.now(UTC)
    op.get_bind().execute(
        sa.insert(requirements).values(
            id=uuid.uuid4(), **PAPER_CONSENT, created_at=now, updated_at=now
        )
    )


def downgrade() -> None:
    connection = op.get_bind()
    found = sa.select(requirements.c.id).where(requirements.c.code == PAPER_CONSENT["code"])
    linked = sa.select(items.c.id).where(items.c.requirement_id.in_(found))
    connection.execute(
        sa.update(documents).where(documents.c.item_id.in_(linked)).values(item_id=None)
    )
    connection.execute(sa.delete(items).where(items.c.requirement_id.in_(found)))
    connection.execute(sa.delete(requirements).where(requirements.c.code == PAPER_CONSENT["code"]))
    with op.batch_alter_table("document_requirements", schema=None) as batch_op:
        batch_op.drop_column("walk_in_only")

    with op.batch_alter_table("applications", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_applications_source"), type_="check")
        batch_op.drop_column("source")

    with op.batch_alter_table("company_invites", schema=None) as batch_op:
        batch_op.drop_index(batch_op.f("ix_company_invites_organization_id"))

    op.drop_table("company_invites")
