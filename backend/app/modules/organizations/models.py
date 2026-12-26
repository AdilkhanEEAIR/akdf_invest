from datetime import date
from decimal import Decimal
from enum import StrEnum
from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, Numeric, String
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
    region_id: Mapped[UUID] = mapped_column(ForeignKey("regions.id"))
    address: Mapped[str] = mapped_column(String(300))
    director_full_name: Mapped[str] = mapped_column(String(150))
    contact_phone: Mapped[str] = mapped_column(String(20))
    contact_email: Mapped[str] = mapped_column(String(254))
    employees_count: Mapped[int]
    website: Mapped[str | None] = mapped_column(String(300))


class PersonKind(StrEnum):
    FOUNDER = "founder"
    MANAGER = "manager"


class AccountCurrency(StrEnum):
    KGS = "KGS"
    USD = "USD"
    EUR = "EUR"
    RUB = "RUB"
    AZN = "AZN"


class OrganizationPerson(IdMixin, Base):
    __tablename__ = "organization_people"
    __table_args__ = (
        CheckConstraint(enum_check("kind", PersonKind), name="kind"),
        CheckConstraint("share_percent > 0 AND share_percent <= 100", name="share_percent"),
    )

    organization_id: Mapped[UUID] = mapped_column(ForeignKey("organizations.id"), index=True)
    kind: Mapped[str] = mapped_column(String(10))
    position_no: Mapped[int]
    full_name: Mapped[str] = mapped_column(String(200))
    share_percent: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    position: Mapped[str | None] = mapped_column(String(100))
    is_beneficiary: Mapped[bool] = mapped_column(default=False)


class OrganizationAccount(IdMixin, Base):
    __tablename__ = "organization_accounts"
    __table_args__ = (CheckConstraint(enum_check("currency", AccountCurrency), name="currency"),)

    organization_id: Mapped[UUID] = mapped_column(ForeignKey("organizations.id"), index=True)
    position_no: Mapped[int]
    bank: Mapped[str] = mapped_column(String(150))
    currency: Mapped[str] = mapped_column(String(3))
    last_digits: Mapped[str] = mapped_column(String(4))
