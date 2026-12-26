from datetime import date, datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, TimestampMixin, enum_check


class QuestionStatus(StrEnum):
    NEW = "new"
    ANSWERED = "answered"
    CLOSED = "closed"


class ArticleStatus(StrEnum):
    DRAFT = "draft"
    PUBLISHED = "published"


class Outcome(StrEnum):
    ANSWERED = "answered"
    NO_ANSWER = "no_answer"
    OFF_TOPIC = "off_topic"
    UNAVAILABLE = "unavailable"


class Rating(StrEnum):
    UP = "up"
    DOWN = "down"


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


class KnowledgeArticle(IdMixin, TimestampMixin, Base):
    __tablename__ = "knowledge_articles"
    __table_args__ = (CheckConstraint(enum_check("status", ArticleStatus), name="status"),)

    texts: Mapped[dict[str, Any]] = mapped_column(JSON)
    source_title: Mapped[str] = mapped_column(String(200))
    source_url: Mapped[str] = mapped_column(String(500))
    checked_on: Mapped[date | None]
    review_due_on: Mapped[date | None]
    status: Mapped[str] = mapped_column(String(10), index=True)
    version: Mapped[int]
    updated_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))


class AssistantDialog(IdMixin, CreatedMixin, Base):
    __tablename__ = "assistant_dialogs"
    __table_args__ = (
        CheckConstraint(enum_check("outcome", Outcome), name="outcome"),
        CheckConstraint(enum_check("rating", Rating), name="rating"),
        CheckConstraint("locale IN ('ru', 'ky', 'en')", name="locale"),
        Index("ix_assistant_dialogs_created_at", "created_at"),
    )

    question: Mapped[str] = mapped_column(Text)
    locale: Mapped[str] = mapped_column(String(2))
    article_ids: Mapped[list[str]] = mapped_column(JSON)
    outcome: Mapped[str] = mapped_column(String(12))
    rating: Mapped[str | None] = mapped_column(String(4))
    handled_at: Mapped[datetime | None]
