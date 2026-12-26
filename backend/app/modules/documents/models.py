from datetime import datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import (
    JSON,
    BigInteger,
    CheckConstraint,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    false,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, TimestampMixin, enum_check


class DocumentKind(StrEnum):
    BUSINESS_PLAN = "business_plan"
    FINANCIAL_MODEL = "financial_model"
    REGISTRATION_CERTIFICATE = "registration_certificate"
    CHARTER = "charter"
    OTHER = "other"


class TextStatus(StrEnum):
    NOT_APPLICABLE = "not_applicable"
    PENDING = "pending"
    EXTRACTED = "extracted"
    FAILED = "failed"


class RequirementGroup(StrEnum):
    APPLICATION = "application"
    BUSINESS_PLAN = "business_plan"
    FINANCIAL = "financial"
    LEGAL = "legal"
    PERMITS = "permits"


class RequiredFor(StrEnum):
    SUBMISSION = "submission"
    COMMITTEE = "committee"
    OPTIONAL = "optional"


class ItemStatus(StrEnum):
    REQUESTED = "requested"
    RECEIVED = "received"
    ACCEPTED = "accepted"
    RETURNED = "returned"


class CheckStatus(StrEnum):
    PENDING = "pending"
    DONE = "done"
    NOT_APPLICABLE = "not_applicable"
    FAILED = "failed"


class ScanStatus(StrEnum):
    OFF = "off"
    PENDING = "pending"
    CLEAN = "clean"
    INFECTED = "infected"
    FAILED = "failed"


class DocumentRequirement(IdMixin, TimestampMixin, Base):
    __tablename__ = "document_requirements"
    __table_args__ = (
        CheckConstraint(enum_check("group_code", RequirementGroup), name="group_code"),
        CheckConstraint(enum_check("kind", DocumentKind), name="kind"),
        CheckConstraint(enum_check("required_for", RequiredFor), name="required_for"),
    )

    code: Mapped[str] = mapped_column(String(40), unique=True)
    group_code: Mapped[str] = mapped_column(String(20))
    name_ru: Mapped[str] = mapped_column(String(200))
    name_ky: Mapped[str] = mapped_column(String(200))
    name_en: Mapped[str] = mapped_column(String(200))
    hint_ru: Mapped[str | None] = mapped_column(String(500))
    hint_ky: Mapped[str | None] = mapped_column(String(500))
    hint_en: Mapped[str | None] = mapped_column(String(500))
    kind: Mapped[str] = mapped_column(String(30))
    required_for: Mapped[str] = mapped_column(String(20))
    extensions: Mapped[list[str]] = mapped_column(JSON)
    position: Mapped[int]
    is_active: Mapped[bool] = mapped_column(default=True)
    walk_in_only: Mapped[bool] = mapped_column(default=False, server_default=false())


class DocumentItem(IdMixin, TimestampMixin, Base):
    __tablename__ = "document_items"
    __table_args__ = (
        CheckConstraint(enum_check("status", ItemStatus), name="status"),
        UniqueConstraint("application_id", "requirement_id"),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"), index=True)
    requirement_id: Mapped[UUID] = mapped_column(ForeignKey("document_requirements.id"))
    status: Mapped[str] = mapped_column(String(20))
    note: Mapped[str | None] = mapped_column(Text)
    reviewed_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    reviewed_at: Mapped[datetime | None]
    info_request_id: Mapped[UUID | None] = mapped_column(ForeignKey("info_requests.id"))


class Document(IdMixin, CreatedMixin, Base):
    __tablename__ = "documents"
    __table_args__ = (
        CheckConstraint(enum_check("kind", DocumentKind), name="kind"),
        CheckConstraint(enum_check("text_status", TextStatus), name="text_status"),
        CheckConstraint(enum_check("scan_status", ScanStatus), name="scan_status"),
        Index("ix_documents_application_kind", "application_id", "kind"),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"))
    kind: Mapped[str] = mapped_column(String(30))
    original_filename: Mapped[str] = mapped_column(String(255))
    storage_key: Mapped[str] = mapped_column(String(100), unique=True)
    mime_type: Mapped[str] = mapped_column(String(100))
    size_bytes: Mapped[int] = mapped_column(BigInteger)
    sha256: Mapped[str] = mapped_column(String(64))
    uploaded_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    text_status: Mapped[str] = mapped_column(String(20))
    text_error: Mapped[str | None] = mapped_column(String(50))
    page_count: Mapped[int | None]
    deleted_at: Mapped[datetime | None]
    item_id: Mapped[UUID | None] = mapped_column(ForeignKey("document_items.id"), index=True)
    version_no: Mapped[int] = mapped_column(default=1, server_default="1")
    scan_status: Mapped[str] = mapped_column(
        String(10), default=ScanStatus.OFF, server_default=ScanStatus.OFF
    )


class DocumentCheck(IdMixin, Base):
    __tablename__ = "document_checks"
    __table_args__ = (CheckConstraint(enum_check("status", CheckStatus), name="status"),)

    document_id: Mapped[UUID] = mapped_column(ForeignKey("documents.id"), unique=True)
    status: Mapped[str] = mapped_column(String(20))
    findings: Mapped[list[dict[str, object]]] = mapped_column(JSON)
    checked_at: Mapped[datetime | None]


class DocumentText(Base):
    __tablename__ = "document_texts"

    document_id: Mapped[UUID] = mapped_column(ForeignKey("documents.id"), primary_key=True)
    pages: Mapped[list[str]] = mapped_column(JSON)
    char_count: Mapped[int]
    text_sha256: Mapped[str] = mapped_column(String(64))
