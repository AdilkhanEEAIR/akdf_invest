from datetime import date, datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from sqlalchemy import (
    JSON,
    BigInteger,
    CheckConstraint,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, TimestampMixin, enum_check
from app.modules.applications.voting import RoundResult, VoteChoice
from app.modules.users.public import Expertise


class ApplicationStatus(StrEnum):
    DRAFT = "draft"
    SUBMITTED = "submitted"
    PRESCREENING = "prescreening"
    IN_REVIEW = "in_review"
    INFO_REQUESTED = "info_requested"
    COMMITTEE = "committee"
    APPROVED = "approved"
    REJECTED = "rejected"
    WITHDRAWN = "withdrawn"


class WizardStep(StrEnum):
    COMPANY = "company"
    PROJECT = "project"
    FINANCE = "finance"
    DOCUMENTS = "documents"
    REVIEW = "review"


class FinancingType(StrEnum):
    EQUITY = "equity"
    LOAN = "loan"
    GRANT = "grant"


class ExitStrategy(StrEnum):
    FOUNDERS_BUYBACK = "founders_buyback"
    STRATEGIC_SALE = "strategic_sale"
    THIRD_PARTY_SALE = "third_party_sale"
    OTHER = "other"


class ApplicationSource(StrEnum):
    ONLINE = "online"
    WALK_IN = "walk_in"


class Application(IdMixin, TimestampMixin, Base):
    __tablename__ = "applications"
    __table_args__ = (
        CheckConstraint(enum_check("status", ApplicationStatus), name="status"),
        CheckConstraint(enum_check("current_step", WizardStep), name="current_step"),
        CheckConstraint(enum_check("source", ApplicationSource), name="source"),
        CheckConstraint(enum_check("financing_type", FinancingType), name="financing_type"),
        CheckConstraint(enum_check("exit_strategy", ExitStrategy), name="exit_strategy"),
    )

    seq: Mapped[int | None] = mapped_column(unique=True)
    number: Mapped[str | None] = mapped_column(String(20), unique=True)
    fund_profile_id: Mapped[UUID] = mapped_column(ForeignKey("fund_profiles.id"))
    organization_id: Mapped[UUID] = mapped_column(ForeignKey("organizations.id"), index=True)
    created_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    assigned_analyst_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(String(20), index=True, default=ApplicationStatus.DRAFT)
    current_step: Mapped[str] = mapped_column(String(20), default=WizardStep.COMPANY)
    source: Mapped[str] = mapped_column(
        String(10), default=ApplicationSource.ONLINE, server_default=ApplicationSource.ONLINE.value
    )
    version: Mapped[int] = mapped_column(default=1)

    title: Mapped[str | None] = mapped_column(String(150))
    sector_id: Mapped[UUID | None] = mapped_column(ForeignKey("sectors.id"), index=True)
    project_region_id: Mapped[UUID | None] = mapped_column(ForeignKey("regions.id"))
    description: Mapped[str | None] = mapped_column(Text)
    goals: Mapped[str | None] = mapped_column(Text)
    new_jobs_count: Mapped[int | None]
    planned_start_date: Mapped[date | None]
    implementation_months: Mapped[int | None]
    prohibited_flags: Mapped[dict[str, bool] | None] = mapped_column(JSON)

    financing_type: Mapped[str | None] = mapped_column(String(10))
    total_project_cost: Mapped[int | None] = mapped_column(BigInteger)
    requested_amount: Mapped[int | None] = mapped_column(BigInteger)
    own_contribution: Mapped[int | None] = mapped_column(BigInteger)
    other_financing: Mapped[int] = mapped_column(BigInteger, default=0)
    investment_term_months: Mapped[int | None]
    current_annual_revenue: Mapped[int | None] = mapped_column(BigInteger)
    projected_annual_revenue: Mapped[int | None] = mapped_column(BigInteger)
    projected_annual_net_profit: Mapped[int | None] = mapped_column(BigInteger)
    payback_months: Mapped[int | None]
    exit_strategy: Mapped[str | None] = mapped_column(String(30))
    exit_strategy_note: Mapped[str | None] = mapped_column(Text)

    company_snapshot: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    consent_accepted_at: Mapped[datetime | None]
    submitted_at: Mapped[datetime | None]
    decision_due_at: Mapped[datetime | None] = mapped_column(index=True)
    decided_at: Mapped[datetime | None]
    withdrawal_reason: Mapped[str | None] = mapped_column(Text)
    review_route: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON)


class ApplicationStatusHistory(IdMixin, CreatedMixin, Base):
    __tablename__ = "application_status_history"
    __table_args__ = (
        Index("ix_application_status_history_application_created", "application_id", "created_at"),
        UniqueConstraint(
            "application_id", "position", name="uq_application_status_history_position"
        ),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"))
    position: Mapped[int]
    transition_code: Mapped[str] = mapped_column(String(5))
    from_status: Mapped[str | None] = mapped_column(String(20))
    to_status: Mapped[str] = mapped_column(String(20))
    actor_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    actor_role: Mapped[str] = mapped_column(String(20))
    comment: Mapped[str | None] = mapped_column(Text)


class InfoRequestStatus(StrEnum):
    OPEN = "open"
    ANSWERED = "answered"
    CANCELLED = "cancelled"


class InfoRequest(IdMixin, TimestampMixin, Base):
    __tablename__ = "info_requests"
    __table_args__ = (
        CheckConstraint(enum_check("status", InfoRequestStatus), name="status"),
        Index("ix_info_requests_application_created", "application_id", "created_at"),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"))
    requested_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    message: Mapped[str] = mapped_column(Text)
    due_at: Mapped[datetime | None]
    status: Mapped[str] = mapped_column(String(20), default=InfoRequestStatus.OPEN)
    response_message: Mapped[str | None] = mapped_column(Text)
    responded_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    responded_at: Mapped[datetime | None]
    reminded_at: Mapped[datetime | None]


class Recommendation(StrEnum):
    APPROVE = "approve"
    APPROVE_WITH_CONDITIONS = "approve_with_conditions"
    REJECT = "reject"


class DecisionOutcome(StrEnum):
    APPROVED = "approved"
    REJECTED = "rejected"


class Comment(IdMixin, CreatedMixin, Base):
    __tablename__ = "comments"
    __table_args__ = (Index("ix_comments_application_created", "application_id", "created_at"),)

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"))
    author_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    body: Mapped[str] = mapped_column(Text)


class ContactKind(StrEnum):
    CALL = "call"
    MEETING = "meeting"
    VISIT = "visit"
    EMAIL = "email"


class ContactEntry(IdMixin, CreatedMixin, Base):
    __tablename__ = "contact_log"
    __table_args__ = (
        CheckConstraint(enum_check("kind", ContactKind), name="kind"),
        CheckConstraint("(next_step IS NULL) = (next_step_due IS NULL)", name="next_step"),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"), index=True)
    author_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    kind: Mapped[str] = mapped_column(String(10))
    happened_at: Mapped[datetime]
    participants: Mapped[str] = mapped_column(String(300))
    summary: Mapped[str] = mapped_column(Text)
    next_step: Mapped[str | None] = mapped_column(String(300))
    next_step_due: Mapped[date | None]
    step_done_at: Mapped[datetime | None]
    step_done_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    edited_at: Mapped[datetime | None]


class OpinionStatus(StrEnum):
    REQUESTED = "requested"
    SUBMITTED = "submitted"


class OpinionVerdict(StrEnum):
    POSITIVE = "positive"
    WITH_REMARKS = "with_remarks"
    NEGATIVE = "negative"


class ExpertOpinion(IdMixin, CreatedMixin, Base):
    __tablename__ = "expert_opinions"
    __table_args__ = (
        CheckConstraint(enum_check("expertise", Expertise), name="expertise"),
        CheckConstraint(enum_check("status", OpinionStatus), name="status"),
        CheckConstraint(enum_check("verdict", OpinionVerdict), name="verdict"),
        CheckConstraint(
            "(status = 'submitted') = (verdict IS NOT NULL AND body IS NOT NULL"
            " AND submitted_at IS NOT NULL)",
            name="answer",
        ),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"), index=True)
    expertise: Mapped[str] = mapped_column(String(20))
    assigned_to_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    requested_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    question: Mapped[str | None] = mapped_column(Text)
    due_on: Mapped[date]
    status: Mapped[str] = mapped_column(String(10), default=OpinionStatus.REQUESTED.value)
    verdict: Mapped[str | None] = mapped_column(String(20))
    body: Mapped[str | None] = mapped_column(Text)
    submitted_at: Mapped[datetime | None]


class Conclusion(IdMixin, TimestampMixin, Base):
    __tablename__ = "conclusions"
    __table_args__ = (
        CheckConstraint(enum_check("recommendation", Recommendation), name="recommendation"),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"), unique=True)
    author_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    recommendation: Mapped[str] = mapped_column(String(30))
    summary: Mapped[str] = mapped_column(Text)
    strengths: Mapped[str | None] = mapped_column(Text)
    risks: Mapped[str | None] = mapped_column(Text)
    conditions: Mapped[str | None] = mapped_column(Text)
    proposed_amount: Mapped[int | None] = mapped_column(BigInteger)
    proposed_share_percent: Mapped[float | None]
    proposed_rationale: Mapped[str | None] = mapped_column(Text)


class VotingRound(IdMixin, Base):
    __tablename__ = "voting_rounds"
    __table_args__ = (
        CheckConstraint(enum_check("result", RoundResult), name="result"),
        UniqueConstraint("application_id", "position"),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"))
    position: Mapped[int]
    version: Mapped[int]
    opened_at: Mapped[datetime]
    closed_at: Mapped[datetime | None]
    result: Mapped[str | None] = mapped_column(String(20))
    quorum: Mapped[int]
    members: Mapped[list[dict[str, Any]]] = mapped_column(JSON)
    proposal: Mapped[dict[str, Any]] = mapped_column(JSON)


class Vote(IdMixin, CreatedMixin, Base):
    __tablename__ = "votes"
    __table_args__ = (
        CheckConstraint(enum_check("choice", VoteChoice), name="choice"),
        UniqueConstraint("round_id", "voter_id"),
    )

    round_id: Mapped[UUID] = mapped_column(ForeignKey("voting_rounds.id"))
    voter_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    choice: Mapped[str] = mapped_column(String(10))
    reason_code: Mapped[str | None] = mapped_column(String(40))
    comment: Mapped[str | None] = mapped_column(Text)
    dissent: Mapped[str | None] = mapped_column(Text)
    dissent_at: Mapped[datetime | None]


class MeetingStatus(StrEnum):
    PLANNED = "planned"
    HELD = "held"
    CANCELLED = "cancelled"


class Meeting(IdMixin, TimestampMixin, Base):
    __tablename__ = "meetings"
    __table_args__ = (CheckConstraint(enum_check("status", MeetingStatus), name="status"),)

    number: Mapped[int] = mapped_column(unique=True)
    held_at: Mapped[datetime]
    place: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(10), default=MeetingStatus.PLANNED)
    created_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))


class MeetingItem(IdMixin, Base):
    __tablename__ = "meeting_items"
    __table_args__ = (UniqueConstraint("meeting_id", "application_id"),)

    meeting_id: Mapped[UUID] = mapped_column(ForeignKey("meetings.id"))
    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"), index=True)
    position: Mapped[int]
    speaker_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    round_position: Mapped[int | None]


class Decision(IdMixin, CreatedMixin, Base):
    __tablename__ = "decisions"
    __table_args__ = (CheckConstraint(enum_check("outcome", DecisionOutcome), name="outcome"),)

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"), unique=True)
    decided_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    voting_round_id: Mapped[UUID | None] = mapped_column(ForeignKey("voting_rounds.id"))
    outcome: Mapped[str] = mapped_column(String(10))
    rationale: Mapped[str | None] = mapped_column(Text)
    approved_amount: Mapped[int | None] = mapped_column(BigInteger)
    approved_share_percent: Mapped[float | None]
    conditions: Mapped[str | None] = mapped_column(Text)


class StageOutcome(StrEnum):
    PASSED = "passed"
    RETURNED = "returned"
    CLOSED = "closed"


class ReviewStage(IdMixin, TimestampMixin, Base):
    __tablename__ = "review_stages"
    __table_args__ = (
        CheckConstraint(enum_check("outcome", StageOutcome), name="outcome"),
        UniqueConstraint("application_id", "position"),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"), index=True)
    position: Mapped[int]
    stage_code: Mapped[str] = mapped_column(String(30))
    started_at: Mapped[datetime]
    due_at: Mapped[datetime]
    finished_at: Mapped[datetime | None]
    paused_at: Mapped[datetime | None]
    paused_working_days: Mapped[int] = mapped_column(default=0)
    outcome: Mapped[str | None] = mapped_column(String(10))
    note: Mapped[str | None] = mapped_column(Text)
    started_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    finished_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
