from datetime import date, datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column, validates

from app.core.db import Base, CreatedMixin, IdMixin, TimestampMixin, enum_check


class UserRole(StrEnum):
    APPLICANT = "applicant"
    ANALYST = "analyst"
    BOARD = "board"
    ADMIN = "admin"
    EXPERT = "expert"


class Expertise(StrEnum):
    LEGAL = "legal"
    RISK = "risk"
    VALUATION = "valuation"


class UserLocale(StrEnum):
    RU = "ru"
    KY = "ky"
    EN = "en"


def normalize_email(email: str) -> str:
    return email.strip().lower()


class User(IdMixin, TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(enum_check("role", UserRole), name="role"),
        CheckConstraint(enum_check("locale", UserLocale), name="locale"),
        CheckConstraint(enum_check("expertise", Expertise), name="expertise"),
    )

    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(150))
    role: Mapped[str] = mapped_column(String(20), index=True)
    expertise: Mapped[str | None] = mapped_column(String(20))
    organization_id: Mapped[UUID | None] = mapped_column(ForeignKey("organizations.id"), index=True)
    locale: Mapped[str] = mapped_column(String(2), default=UserLocale.RU.value)
    is_active: Mapped[bool] = mapped_column(default=True)
    last_login_at: Mapped[datetime | None]
    muted_emails: Mapped[list[str]] = mapped_column(JSON, default=list, server_default="[]")

    @validates("email")
    def _normalize_email(self, _: str, value: str) -> str:
        return normalize_email(value)


class NotificationType(StrEnum):
    SUBMITTED = "application.submitted"
    READY_FOR_REVIEW = "application.ready_for_review"
    INFO_REQUESTED = "application.info_requested"
    INFO_ANSWERED = "application.info_answered"
    INFO_REQUEST_CANCELLED = "application.info_request_cancelled"
    SENT_TO_COMMITTEE = "application.sent_to_committee"
    APPROVED = "application.approved"
    REJECTED = "application.rejected"
    WITHDRAWN = "application.withdrawn"
    DEADLINE_APPROACHING = "application.deadline_approaching"
    STAGE_DUE_SOON = "application.stage_due_soon"
    STAGE_OVERDUE = "application.stage_overdue"
    RETURNED = "application.returned"
    QUESTION_ANSWERED = "question.answered"
    EXPERT_REQUESTED = "expert.requested"
    EXPERT_SUBMITTED = "expert.submitted"
    MEETING_PLANNED = "meeting.planned"
    MEETING_CANCELLED = "meeting.cancelled"
    OBLIGATION_DUE_SOON = "obligation.due_soon"
    OBLIGATION_OVERDUE = "obligation.overdue"
    OBLIGATION_SUBMITTED = "obligation.submitted"
    OBLIGATION_RETURNED = "obligation.returned"
    CONTRACT_REQUESTED = "contract.approval_requested"
    CONTRACT_RETURNED = "contract.returned"
    CONTRACT_APPROVED = "contract.approved"
    TRANCHE_REQUESTED = "tranche.requested"
    TRANCHE_APPROVED = "tranche.approved"
    TRANCHE_REJECTED = "tranche.rejected"
    TRANCHE_PAID = "tranche.paid"
    REPORT_DUE = "project_report.due"
    REPORT_OVERDUE = "project_report.overdue"
    REPORT_SUBMITTED = "project_report.submitted"
    REPORT_ACCEPTED = "project_report.accepted"
    REPORT_RETURNED = "project_report.returned"
    ASSIGNMENT_GIVEN = "assignment.given"
    ASSIGNMENT_DONE = "assignment.done"
    ASSIGNMENT_ACCEPTED = "assignment.accepted"
    ASSIGNMENT_RETURNED = "assignment.returned"
    ASSIGNMENT_CANCELLED = "assignment.cancelled"
    ASSIGNMENT_OVERDUE = "assignment.overdue"
    SUBSTITUTION_SET = "substitution.set"
    LETTER_REGISTERED = "letter.registered"
    LETTER_REQUESTED = "letter.approval_requested"
    LETTER_RETURNED = "letter.returned"
    LETTER_APPROVED = "letter.approved"


class Notification(IdMixin, CreatedMixin, Base):
    __tablename__ = "notifications"
    __table_args__ = (
        CheckConstraint(enum_check("type", NotificationType), name="type"),
        Index("ix_notifications_user_read_created", "user_id", "is_read", "created_at"),
    )

    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    type: Mapped[str] = mapped_column(String(50))
    application_id: Mapped[UUID | None] = mapped_column(ForeignKey("applications.id"))
    params: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    is_read: Mapped[bool] = mapped_column(default=False)


class Substitution(IdMixin, CreatedMixin, Base):
    __tablename__ = "substitutions"
    __table_args__ = (
        CheckConstraint("user_id <> substitute_id", name="not_self"),
        CheckConstraint("ends_on >= starts_on", name="period"),
    )

    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    substitute_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    starts_on: Mapped[date]
    ends_on: Mapped[date]
    starts_at: Mapped[datetime]
    ends_at: Mapped[datetime]
    created_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    cancelled_at: Mapped[datetime | None]


class MailTemplate(StrEnum):
    INFO_REQUEST = "info_request"
    DECISION = "decision"
    DEADLINE_REMINDER = "deadline_reminder"
    RESET_LINK = "password_reset"


class MailStatus(StrEnum):
    QUEUED = "queued"
    SENT = "sent"
    FAILED = "failed"
    OFF = "off"


class OutboxMessage(IdMixin, TimestampMixin, Base):
    __tablename__ = "outbox_messages"
    __table_args__ = (
        CheckConstraint(enum_check("template", MailTemplate), name="template"),
        CheckConstraint(enum_check("status", MailStatus), name="status"),
    )

    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    address: Mapped[str] = mapped_column(String(254))
    template: Mapped[str] = mapped_column(String(30))
    locale: Mapped[str] = mapped_column(String(2))
    data: Mapped[dict[str, Any] | None] = mapped_column(JSON(none_as_null=True))
    status: Mapped[str] = mapped_column(String(10))
    attempts: Mapped[int] = mapped_column(default=0)
    sent_at: Mapped[datetime | None]
    error: Mapped[str | None] = mapped_column(String(100))
