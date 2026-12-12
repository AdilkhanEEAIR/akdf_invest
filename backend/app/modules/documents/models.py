from datetime import datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import JSON, BigInteger, CheckConstraint, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, enum_check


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


class Document(IdMixin, CreatedMixin, Base):
    __tablename__ = "documents"
    __table_args__ = (
        CheckConstraint(enum_check("kind", DocumentKind), name="kind"),
        CheckConstraint(enum_check("text_status", TextStatus), name="text_status"),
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


class DocumentText(Base):
    __tablename__ = "document_texts"

    document_id: Mapped[UUID] = mapped_column(ForeignKey("documents.id"), primary_key=True)
    pages: Mapped[list[str]] = mapped_column(JSON)
    char_count: Mapped[int]
    text_sha256: Mapped[str] = mapped_column(String(64))
