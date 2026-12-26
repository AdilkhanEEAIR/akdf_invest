from datetime import datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, current_time, enum_check


class CounterpartyKind(StrEnum):
    PERSON = "person"
    COMPANY = "company"


class Relation(StrEnum):
    FOUNDER = "founder"
    MANAGER = "manager"
    DIRECTOR = "director"
    RELATIVE = "relative"
    AFFILIATE = "affiliate"


class LinkSource(StrEnum):
    PROFILE = "profile"
    MANUAL = "manual"


class Counterparty(IdMixin, CreatedMixin, Base):
    __tablename__ = "counterparties"
    __table_args__ = (CheckConstraint(enum_check("kind", CounterpartyKind), name="kind"),)

    kind: Mapped[str] = mapped_column(String(10))
    name: Mapped[str] = mapped_column(String(200))
    name_key: Mapped[str] = mapped_column(String(200), index=True)
    inn: Mapped[str | None] = mapped_column(String(14), unique=True)
    organization_id: Mapped[UUID | None] = mapped_column(
        ForeignKey("organizations.id"), unique=True
    )


class CounterpartyLink(IdMixin, CreatedMixin, Base):
    __tablename__ = "counterparty_links"
    __table_args__ = (
        CheckConstraint(enum_check("relation", Relation), name="relation"),
        CheckConstraint(enum_check("source", LinkSource), name="source"),
        UniqueConstraint("counterparty_id", "company_id", "relation"),
    )

    counterparty_id: Mapped[UUID] = mapped_column(ForeignKey("counterparties.id"))
    company_id: Mapped[UUID] = mapped_column(ForeignKey("counterparties.id"), index=True)
    relation: Mapped[str] = mapped_column(String(10))
    detail: Mapped[str | None] = mapped_column(String(300))
    source: Mapped[str] = mapped_column(String(10))
    created_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))


class CounterpartyMatch(IdMixin, Base):
    __tablename__ = "counterparty_matches"
    __table_args__ = (UniqueConstraint("first_id", "second_id"),)

    first_id: Mapped[UUID] = mapped_column(ForeignKey("counterparties.id"))
    second_id: Mapped[UUID] = mapped_column(ForeignKey("counterparties.id"), index=True)
    is_same: Mapped[bool]
    decided_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    decided_at: Mapped[datetime] = mapped_column(default=current_time)
