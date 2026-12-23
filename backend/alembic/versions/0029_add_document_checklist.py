import json
import uuid
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import sqlalchemy as sa
from alembic import op

revision: str = "0029"
down_revision: str | None = "0028"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

DATA = Path(__file__).resolve().parent.parent / "data" / "0029_document_requirements.json"
OTHER_ITEM = "budget_and_quotes"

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
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("updated_at", sa.DateTime(timezone=True)),
)
items = sa.table(
    "document_items",
    sa.column("id", sa.Uuid()),
    sa.column("application_id", sa.Uuid()),
    sa.column("requirement_id", sa.Uuid()),
    sa.column("status", sa.String()),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("updated_at", sa.DateTime(timezone=True)),
)
documents = sa.table(
    "documents",
    sa.column("id", sa.Uuid()),
    sa.column("application_id", sa.Uuid()),
    sa.column("kind", sa.String()),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("deleted_at", sa.DateTime(timezone=True)),
    sa.column("item_id", sa.Uuid()),
    sa.column("version_no", sa.Integer()),
)
applications = sa.table("applications", sa.column("id", sa.Uuid()))


def default_requirements() -> list[dict[str, Any]]:
    loaded: list[dict[str, Any]] = json.loads(DATA.read_text(encoding="utf-8"))
    return loaded


def fill_checklists() -> None:
    connection = op.get_bind()
    now = datetime.now(UTC)
    by_code: dict[str, uuid.UUID] = {}
    by_kind: dict[str, str] = {}
    for position, requirement in enumerate(default_requirements(), start=1):
        requirement_id = uuid.uuid4()
        by_code[requirement["code"]] = requirement_id
        by_kind.setdefault(requirement["kind"], requirement["code"])
        connection.execute(
            sa.insert(requirements).values(
                id=requirement_id,
                code=requirement["code"],
                group_code=requirement["group_code"],
                name_ru=requirement["name_ru"],
                name_ky=requirement["name_ky"],
                name_en=requirement["name_en"],
                hint_ru=requirement.get("hint_ru"),
                hint_ky=requirement.get("hint_ky"),
                hint_en=requirement.get("hint_en"),
                kind=requirement["kind"],
                required_for=requirement["required_for"],
                extensions=requirement["extensions"],
                position=position,
                is_active=True,
                created_at=now,
                updated_at=now,
            )
        )
    by_kind["other"] = OTHER_ITEM
    for (application_id,) in connection.execute(sa.select(applications.c.id)).all():
        item_ids = {code: uuid.uuid4() for code in by_code}
        files = connection.execute(
            sa.select(documents.c.id, documents.c.kind, documents.c.deleted_at)
            .where(documents.c.application_id == application_id)
            .order_by(documents.c.created_at, documents.c.id)
        ).all()
        versions: dict[str, int] = {}
        received: set[str] = set()
        links: list[tuple[object, str, int]] = []
        for document_id, kind, deleted_at in files:
            code = by_kind.get(kind, OTHER_ITEM)
            versions[code] = versions.get(code, 0) + 1
            if deleted_at is None:
                received.add(code)
            links.append((document_id, code, versions[code]))
        for code, requirement_id in by_code.items():
            connection.execute(
                sa.insert(items).values(
                    id=item_ids[code],
                    application_id=application_id,
                    requirement_id=requirement_id,
                    status="received" if code in received else "requested",
                    created_at=now,
                    updated_at=now,
                )
            )
        for document_id, code, version in links:
            connection.execute(
                sa.update(documents)
                .where(documents.c.id == document_id)
                .values(item_id=item_ids[code], version_no=version)
            )


def upgrade() -> None:
    op.create_table(
        "document_requirements",
        sa.Column("code", sa.String(length=40), nullable=False),
        sa.Column("group_code", sa.String(length=20), nullable=False),
        sa.Column("name_ru", sa.String(length=200), nullable=False),
        sa.Column("name_ky", sa.String(length=200), nullable=False),
        sa.Column("name_en", sa.String(length=200), nullable=False),
        sa.Column("hint_ru", sa.String(length=500), nullable=True),
        sa.Column("hint_ky", sa.String(length=500), nullable=True),
        sa.Column("hint_en", sa.String(length=500), nullable=True),
        sa.Column("kind", sa.String(length=30), nullable=False),
        sa.Column("required_for", sa.String(length=20), nullable=False),
        sa.Column("extensions", sa.JSON(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "group_code IN ('application', 'business_plan', 'financial', 'legal', 'permits')",
            name=op.f("ck_document_requirements_group_code"),
        ),
        sa.CheckConstraint(
            "kind IN ('business_plan', 'financial_model', 'registration_certificate', "
            "'charter', 'other')",
            name=op.f("ck_document_requirements_kind"),
        ),
        sa.CheckConstraint(
            "required_for IN ('submission', 'committee', 'optional')",
            name=op.f("ck_document_requirements_required_for"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_document_requirements")),
        sa.UniqueConstraint("code", name=op.f("uq_document_requirements_code")),
    )
    op.create_table(
        "document_items",
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("requirement_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("reviewed_by_id", sa.Uuid(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("info_request_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('requested', 'received', 'accepted', 'returned')",
            name=op.f("ck_document_items_status"),
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["applications.id"],
            name=op.f("fk_document_items_application_id_applications"),
        ),
        sa.ForeignKeyConstraint(
            ["info_request_id"],
            ["info_requests.id"],
            name=op.f("fk_document_items_info_request_id_info_requests"),
        ),
        sa.ForeignKeyConstraint(
            ["requirement_id"],
            ["document_requirements.id"],
            name=op.f("fk_document_items_requirement_id_document_requirements"),
        ),
        sa.ForeignKeyConstraint(
            ["reviewed_by_id"], ["users.id"], name=op.f("fk_document_items_reviewed_by_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_document_items")),
        sa.UniqueConstraint(
            "application_id", "requirement_id", name=op.f("uq_document_items_application_id")
        ),
    )
    op.create_index(op.f("ix_document_items_application_id"), "document_items", ["application_id"])
    if op.get_bind().dialect.name == "sqlite":
        op.execute(
            sa.text(
                "ALTER TABLE documents ADD COLUMN item_id CHAR(32) "
                "CONSTRAINT fk_documents_item_id_document_items REFERENCES document_items (id)"
            )
        )
    else:
        op.add_column("documents", sa.Column("item_id", sa.Uuid(), nullable=True))
        op.create_foreign_key(
            op.f("fk_documents_item_id_document_items"),
            "documents",
            "document_items",
            ["item_id"],
            ["id"],
        )
    op.add_column(
        "documents", sa.Column("version_no", sa.Integer(), server_default="1", nullable=False)
    )
    op.create_index(op.f("ix_documents_item_id"), "documents", ["item_id"])
    fill_checklists()


def downgrade() -> None:
    op.drop_index(op.f("ix_documents_item_id"), table_name="documents")
    op.execute(sa.text("ALTER TABLE documents DROP COLUMN version_no"))
    if op.get_bind().dialect.name == "postgresql":
        op.drop_constraint(
            op.f("fk_documents_item_id_document_items"), "documents", type_="foreignkey"
        )
    op.execute(sa.text("ALTER TABLE documents DROP COLUMN item_id"))
    op.drop_index(op.f("ix_document_items_application_id"), table_name="document_items")
    op.drop_table("document_items")
    op.drop_table("document_requirements")
