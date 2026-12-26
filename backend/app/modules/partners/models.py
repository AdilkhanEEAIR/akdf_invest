from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, enum_check


class PartnerKind(StrEnum):
    CONSULTANT = "consultant"
    APPRAISER = "appraiser"
    AUDITOR = "auditor"
    LAWYER = "lawyer"
    ENGINEER = "engineer"


class PartnerStatus(StrEnum):
    APPLIED = "applied"
    ACCREDITED = "accredited"
    SUSPENDED = "suspended"
    REJECTED = "rejected"


class Partner(IdMixin, CreatedMixin, Base):
    __tablename__ = "partners"
    __table_args__ = (
        CheckConstraint(enum_check("kind", PartnerKind), name="kind"),
        CheckConstraint(enum_check("status", PartnerStatus), name="status"),
        CheckConstraint(
            "status != 'accredited' OR accredited_until IS NOT NULL", name="accredited_until"
        ),
    )

    name: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(20))
    region_id: Mapped[UUID] = mapped_column(ForeignKey("regions.id"))
    languages: Mapped[list[str]] = mapped_column(JSON)
    about: Mapped[str] = mapped_column(String(500))
    contact: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(20), default=PartnerStatus.APPLIED, index=True)
    accredited_until: Mapped[date | None]
    reason: Mapped[str | None] = mapped_column(String(500))
    decided_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    decided_at: Mapped[datetime | None]
