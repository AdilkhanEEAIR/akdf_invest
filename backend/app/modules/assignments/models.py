from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, IdMixin, TimestampMixin, enum_check


class AssignmentStatus(StrEnum):
    OPEN = "open"
    DONE = "done"
    ACCEPTED = "accepted"
    RETURNED = "returned"
    CANCELLED = "cancelled"


class Assignment(IdMixin, TimestampMixin, Base):
    __tablename__ = "assignments"
    __table_args__ = (
        CheckConstraint(enum_check("status", AssignmentStatus), name="status"),
        CheckConstraint("author_id <> assignee_id", name="not_self"),
    )

    author_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    assignee_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    text: Mapped[str] = mapped_column(String(1000))
    due_on: Mapped[date]
    application_id: Mapped[UUID | None] = mapped_column(ForeignKey("applications.id"))
    status: Mapped[str] = mapped_column(String(20), default=AssignmentStatus.OPEN)
    report: Mapped[str | None] = mapped_column(Text)
    done_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    done_at: Mapped[datetime | None]
    note: Mapped[str | None] = mapped_column(Text)
    closed_at: Mapped[datetime | None]
    overdue_at: Mapped[datetime | None]
