from datetime import date, datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, current_time, enum_check


class ProjectStatus(StrEnum):
    ACTIVE = "active"
    EXITED = "exited"


class MetricKind(StrEnum):
    REVENUE = "revenue"
    NET_PROFIT = "net_profit"
    JOBS = "jobs"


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
