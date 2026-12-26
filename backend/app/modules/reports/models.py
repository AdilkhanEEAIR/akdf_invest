from datetime import datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, current_time, enum_check


class ReportKind(StrEnum):
    EXCEL_EXPORT = "excel_export"
    MEMORANDUM = "memorandum"
    PRESENTATION = "presentation"
    BOARD_PROTOCOL = "board_protocol"
    DOSSIER = "dossier"


class ReportStatus(StrEnum):
    PENDING = "pending"
    READY = "ready"
    FAILED = "failed"


class GeneratedReport(IdMixin, CreatedMixin, Base):
    __tablename__ = "generated_reports"
    __table_args__ = (
        CheckConstraint(enum_check("kind", ReportKind), name="kind"),
        CheckConstraint(enum_check("status", ReportStatus), name="status"),
        Index("ix_generated_reports_application_created", "application_id", "created_at"),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"))
    kind: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), default=ReportStatus.PENDING)
    locale: Mapped[str] = mapped_column(String(2))
    storage_key: Mapped[str | None] = mapped_column(String(100))
    filename: Mapped[str | None] = mapped_column(String(255))
    size_bytes: Mapped[int | None] = mapped_column(BigInteger)
    requested_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    job_id: Mapped[UUID | None] = mapped_column(ForeignKey("jobs.id"))
    updated_at: Mapped[datetime] = mapped_column(default=current_time, onupdate=current_time)


class ManagementPack(IdMixin, CreatedMixin, Base):
    __tablename__ = "management_packs"
    __table_args__ = (UniqueConstraint("month", "locale"),)

    month: Mapped[str] = mapped_column(String(7))
    locale: Mapped[str] = mapped_column(String(2))
    xlsx_key: Mapped[str] = mapped_column(String(100))
    pptx_key: Mapped[str] = mapped_column(String(100))
    created_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
