from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, current_time, enum_check


class ProjectStatus(StrEnum):
    ACTIVE = "active"
    EXITED = "exited"


class MetricKind(StrEnum):
    REVENUE = "revenue"
    NET_PROFIT = "net_profit"
    JOBS = "jobs"


class ObligationKind(StrEnum):
    BEFORE_FUNDING = "before_funding"
    ONE_TIME = "one_time"
    RECURRING = "recurring"


class ObligationPeriod(StrEnum):
    QUARTER = "quarter"
    YEAR = "year"


class ObligationStatus(StrEnum):
    OPEN = "open"
    SUBMITTED = "submitted"
    FULFILLED = "fulfilled"
    BREACHED = "breached"
    WAIVED = "waived"


class TrancheStatus(StrEnum):
    PLANNED = "planned"
    REQUESTED = "requested"
    APPROVED = "approved"
    PAID = "paid"
    REJECTED = "rejected"


class ReportStatus(StrEnum):
    DUE = "due"
    SUBMITTED = "submitted"
    ACCEPTED = "accepted"
    RETURNED = "returned"


class CashflowKind(StrEnum):
    INVESTMENT = "investment"
    DIVIDEND = "dividend"
    BUYOUT = "buyout"
    OTHER = "other"


class ExitWay(StrEnum):
    FOUNDERS_BUYBACK = "founders_buyback"
    STRATEGIC_SALE = "strategic_sale"
    THIRD_PARTY_SALE = "third_party_sale"
    OTHER = "other"


class PortfolioProject(IdMixin, CreatedMixin, Base):
    __tablename__ = "portfolio_projects"
    __table_args__ = (CheckConstraint(enum_check("status", ProjectStatus), name="status"),)

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"), unique=True)
    organization_id: Mapped[UUID] = mapped_column(ForeignKey("organizations.id"))
    title: Mapped[str] = mapped_column(String(150))
    sector_id: Mapped[UUID] = mapped_column(ForeignKey("sectors.id"))
    region_id: Mapped[UUID] = mapped_column(ForeignKey("regions.id"))
    status: Mapped[str] = mapped_column(String(10), default=ProjectStatus.ACTIVE)
    invested_amount: Mapped[int] = mapped_column(BigInteger)
    fund_share_percent: Mapped[float]
    planned_jobs: Mapped[int]
    investment_date: Mapped[date]
    planned_exit_date: Mapped[date]
    exited_at: Mapped[date | None]
    exit_note: Mapped[str | None] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(default=current_time, onupdate=current_time)


class PortfolioMetric(IdMixin, CreatedMixin, Base):
    __tablename__ = "portfolio_metrics"
    __table_args__ = (
        CheckConstraint(enum_check("metric", MetricKind), name="metric"),
        UniqueConstraint("project_id", "period", "metric"),
    )

    project_id: Mapped[UUID] = mapped_column(ForeignKey("portfolio_projects.id"))
    period: Mapped[str] = mapped_column(String(7))
    metric: Mapped[str] = mapped_column(String(20))
    plan_value: Mapped[int | None] = mapped_column(BigInteger)
    fact_value: Mapped[int | None] = mapped_column(BigInteger)
    updated_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    updated_at: Mapped[datetime] = mapped_column(default=current_time, onupdate=current_time)


class ProjectFile(IdMixin, CreatedMixin, Base):
    __tablename__ = "project_files"

    project_id: Mapped[UUID] = mapped_column(ForeignKey("portfolio_projects.id"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    mime_type: Mapped[str] = mapped_column(String(100))
    size_bytes: Mapped[int] = mapped_column(BigInteger)
    storage_key: Mapped[str] = mapped_column(String(100))
    uploaded_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))


class Obligation(IdMixin, CreatedMixin, Base):
    __tablename__ = "obligations"
    __table_args__ = (
        CheckConstraint(enum_check("kind", ObligationKind), name="kind"),
        CheckConstraint(enum_check("status", ObligationStatus), name="status"),
        CheckConstraint(
            f"(kind = 'recurring') = (period IS NOT NULL) AND "
            f"(period IS NULL OR {enum_check('period', ObligationPeriod)})",
            name="period",
        ),
        Index("ix_obligations_project_status", "project_id", "status"),
    )

    project_id: Mapped[UUID] = mapped_column(ForeignKey("portfolio_projects.id"))
    title: Mapped[str] = mapped_column(String(500))
    kind: Mapped[str] = mapped_column(String(20))
    period: Mapped[str | None] = mapped_column(String(10))
    due_on: Mapped[date | None]
    status: Mapped[str] = mapped_column(String(10), default=ObligationStatus.OPEN)
    comment: Mapped[str | None] = mapped_column(Text)
    note: Mapped[str | None] = mapped_column(Text)
    file_id: Mapped[UUID | None] = mapped_column(ForeignKey("project_files.id"))
    submitted_at: Mapped[datetime | None]
    closed_at: Mapped[datetime | None]
    checked_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    warned_at: Mapped[datetime | None]
    overdue_at: Mapped[datetime | None]


class Tranche(IdMixin, CreatedMixin, Base):
    __tablename__ = "tranches"
    __table_args__ = (
        CheckConstraint(enum_check("status", TrancheStatus), name="status"),
        CheckConstraint("amount > 0", name="amount_positive"),
        CheckConstraint("(status = 'paid') = (paid_on IS NOT NULL)", name="paid_on"),
        UniqueConstraint("project_id", "position"),
    )

    project_id: Mapped[UUID] = mapped_column(ForeignKey("portfolio_projects.id"))
    position: Mapped[int]
    amount: Mapped[int] = mapped_column(BigInteger)
    purpose: Mapped[str] = mapped_column(String(500))
    planned_on: Mapped[date]
    status: Mapped[str] = mapped_column(String(10), default=TrancheStatus.PLANNED)
    note: Mapped[str | None] = mapped_column(Text)
    requested_at: Mapped[datetime | None]
    decided_at: Mapped[datetime | None]
    decided_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    paid_on: Mapped[date | None]


class TrancheCondition(IdMixin, Base):
    __tablename__ = "tranche_conditions"
    __table_args__ = (UniqueConstraint("tranche_id", "obligation_id"),)

    tranche_id: Mapped[UUID] = mapped_column(ForeignKey("tranches.id"))
    obligation_id: Mapped[UUID] = mapped_column(ForeignKey("obligations.id"))


class ProjectReport(IdMixin, CreatedMixin, Base):
    __tablename__ = "project_reports"
    __table_args__ = (
        CheckConstraint(enum_check("status", ReportStatus), name="status"),
        UniqueConstraint("project_id", "period"),
    )

    project_id: Mapped[UUID] = mapped_column(ForeignKey("portfolio_projects.id"))
    period: Mapped[str] = mapped_column(String(7))
    due_on: Mapped[date]
    status: Mapped[str] = mapped_column(String(10), default=ReportStatus.DUE)
    revenue: Mapped[int | None] = mapped_column(BigInteger)
    net_profit: Mapped[int | None] = mapped_column(BigInteger)
    jobs: Mapped[int | None] = mapped_column(BigInteger)
    comment: Mapped[str | None] = mapped_column(Text)
    note: Mapped[str | None] = mapped_column(Text)
    file_id: Mapped[UUID | None] = mapped_column(ForeignKey("project_files.id"))
    submitted_at: Mapped[datetime | None]
    checked_at: Mapped[datetime | None]
    checked_by_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"))
    overdue_at: Mapped[datetime | None]


class SiteVisit(IdMixin, CreatedMixin, Base):
    __tablename__ = "site_visits"

    project_id: Mapped[UUID] = mapped_column(ForeignKey("portfolio_projects.id"), index=True)
    visited_on: Mapped[date]
    participants: Mapped[str] = mapped_column(String(500))
    findings: Mapped[str] = mapped_column(Text)
    created_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))


class VisitPhoto(IdMixin, Base):
    __tablename__ = "visit_photos"
    __table_args__ = (UniqueConstraint("visit_id", "position"),)

    visit_id: Mapped[UUID] = mapped_column(ForeignKey("site_visits.id"))
    file_id: Mapped[UUID] = mapped_column(ForeignKey("project_files.id"), unique=True)
    position: Mapped[int]


class ProjectCashflow(IdMixin, CreatedMixin, Base):
    __tablename__ = "project_cashflows"
    __table_args__ = (
        CheckConstraint(enum_check("kind", CashflowKind), name="kind"),
        CheckConstraint("amount > 0", name="amount_positive"),
    )

    project_id: Mapped[UUID] = mapped_column(ForeignKey("portfolio_projects.id"), index=True)
    paid_on: Mapped[date]
    amount: Mapped[int] = mapped_column(BigInteger)
    kind: Mapped[str] = mapped_column(String(10))
    note: Mapped[str | None] = mapped_column(Text)
    created_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))


class ExitPlan(IdMixin, CreatedMixin, Base):
    __tablename__ = "exit_plans"
    __table_args__ = (CheckConstraint(enum_check("way", ExitWay), name="way"),)

    project_id: Mapped[UUID] = mapped_column(ForeignKey("portfolio_projects.id"), unique=True)
    way: Mapped[str] = mapped_column(String(20))
    planned_on: Mapped[date]
    note: Mapped[str | None] = mapped_column(Text)


class ExitPayment(IdMixin, Base):
    __tablename__ = "exit_payments"
    __table_args__ = (
        CheckConstraint("amount > 0", name="amount_positive"),
        UniqueConstraint("plan_id", "position"),
    )

    plan_id: Mapped[UUID] = mapped_column(ForeignKey("exit_plans.id"))
    position: Mapped[int]
    due_on: Mapped[date]
    amount: Mapped[int] = mapped_column(BigInteger)
