from datetime import date
from enum import StrEnum
from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, IdMixin, TimestampMixin, enum_check


class LegalForm(StrEnum):
    LLC = "llc"
    JSC_OPEN = "jsc_open"
    JSC_CLOSED = "jsc_closed"
    COOPERATIVE = "cooperative"
    OTHER = "other"


class Organization(IdMixin, TimestampMixin, Base):
    __tablename__ = "organizations"
    __table_args__ = (
        CheckConstraint(enum_check("legal_form", LegalForm), name="legal_form"),
        CheckConstraint("employees_count >= 0", name="employees_count_non_negative"),
    )

    legal_name: Mapped[str] = mapped_column(String(200))
    legal_form: Mapped[str] = mapped_column(String(20))
    inn: Mapped[str] = mapped_column(String(14), unique=True)
    registration_date: Mapped[date]
    country_code: Mapped[str] = mapped_column(String(2))
    region_id: Mapped[UUID | None] = mapped_column(ForeignKey("regions.id"))
    address: Mapped[str] = mapped_column(String(300))
    director_full_name: Mapped[str] = mapped_column(String(150))
    contact_phone: Mapped[str] = mapped_column(String(20))
    contact_email: Mapped[str] = mapped_column(String(254))
    employees_count: Mapped[int]
    website: Mapped[str | None] = mapped_column(String(300))
