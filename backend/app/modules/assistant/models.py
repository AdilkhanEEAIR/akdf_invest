from datetime import datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, enum_check


class QuestionStatus(StrEnum):
    NEW = "new"
    ANSWERED = "answered"
    CLOSED = "closed"


class SupportQuestion(IdMixin, CreatedMixin, Base):
    __tablename__ = "support_questions"
    __table_args__ = (
        CheckConstraint(enum_check("status", QuestionStatus), name="status"),
        CheckConstraint("locale IN ('ru', 'ky', 'en')", name="locale"),
        CheckConstraint("(user_id IS NULL) != (code_hash IS NULL)", name="asked_by"),
        Index("ix_support_questions_status_created", "status", "created_at"),
    )

    question: Mapped[str] = mapped_column(Text)
    locale: Mapped[str] = mapped_column(String(2))
    user_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"), index=True)
    code_hash: Mapped[str | None] = mapped_column(String(64), unique=True)
    status: Mapped[str] = mapped_column(String(10), default=QuestionStatus.NEW)
    answer: Mapped[str | None] = mapped_column(Text)
    handled_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    handled_at: Mapped[datetime | None]
