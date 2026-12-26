from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, TimestampMixin, enum_check


class LetterDirection(StrEnum):
    INCOMING = "incoming"
    OUTGOING = "outgoing"


class LetterStatus(StrEnum):
    REGISTERED = "registered"
    IN_WORK = "in_work"
    DONE = "done"
    FILED = "filed"
    DRAFT = "draft"
    ON_APPROVAL = "on_approval"
    APPROVED = "approved"
    SENT = "sent"
    CANCELLED = "cancelled"


class LetterNumberCounter(Base):
    __tablename__ = "letter_number_counters"
    __table_args__ = (CheckConstraint(enum_check("direction", LetterDirection), name="direction"),)

    year: Mapped[int] = mapped_column(primary_key=True)
    direction: Mapped[str] = mapped_column(String(10), primary_key=True)
    last: Mapped[int]


class Letter(IdMixin, TimestampMixin, Base):
    __tablename__ = "letters"
    __table_args__ = (
        CheckConstraint(enum_check("direction", LetterDirection), name="direction"),
        CheckConstraint(enum_check("status", LetterStatus), name="status"),
    )

    direction: Mapped[str] = mapped_column(String(10), index=True)
    number: Mapped[str | None] = mapped_column(String(20), unique=True)
    registered_on: Mapped[date | None]
    their_number: Mapped[str | None] = mapped_column(String(60))
    their_date: Mapped[date | None]
    counterparty: Mapped[str] = mapped_column(String(300))
    subject: Mapped[str] = mapped_column(String(300))
    body: Mapped[str | None] = mapped_column(Text)
    file_key: Mapped[str | None] = mapped_column(String(200))
    file_name: Mapped[str | None] = mapped_column(String(255))
    file_mime: Mapped[str | None] = mapped_column(String(100))
    application_id: Mapped[UUID | None] = mapped_column(ForeignKey("applications.id"))
    reply_to_id: Mapped[UUID | None] = mapped_column(ForeignKey("letters.id"), index=True)
    status: Mapped[str] = mapped_column(String(20), index=True)
    revision: Mapped[int] = mapped_column(default=1)
    note: Mapped[str | None] = mapped_column(Text)
    created_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    closed_at: Mapped[datetime | None]


class Resolution(IdMixin, CreatedMixin, Base):
    __tablename__ = "resolutions"

    letter_id: Mapped[UUID] = mapped_column(ForeignKey("letters.id"), index=True)
    author_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(String(700))
    due_on: Mapped[date]


class ResolutionAssignment(Base):
    __tablename__ = "resolution_assignments"

    resolution_id: Mapped[UUID] = mapped_column(ForeignKey("resolutions.id"), primary_key=True)
    assignment_id: Mapped[UUID] = mapped_column(
        ForeignKey("assignments.id"), primary_key=True, unique=True
    )


class LetterDecision(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    RETURNED = "returned"


class LetterApproval(IdMixin, Base):
    __tablename__ = "letter_approvals"
    __table_args__ = (
        CheckConstraint(enum_check("decision", LetterDecision), name="decision"),
        UniqueConstraint("letter_id", "revision", "position"),
    )

    letter_id: Mapped[UUID] = mapped_column(ForeignKey("letters.id"))
    revision: Mapped[int]
    position: Mapped[int]
    approver_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    decided_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    decision: Mapped[str] = mapped_column(String(10), default=LetterDecision.PENDING)
    note: Mapped[str | None] = mapped_column(Text)
    decided_at: Mapped[datetime | None]
