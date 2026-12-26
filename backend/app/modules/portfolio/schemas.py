from datetime import date, datetime
from typing import Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.modules.portfolio.models import MetricKind, ProjectStatus

PERIOD_PATTERN = r"^\d{4}-Q[1-4]$"


class Signal(BaseModel):
    metric: MetricKind
    period: str
    plan_value: int
    fact_value: int
    deviation_percent: float


class MetricRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    period: str
    metric: MetricKind
    plan_value: int | None
    fact_value: int | None
    updated_at: datetime


class ProjectRead(BaseModel):
    id: UUID
    application_id: UUID
    application_number: str | None
    title: str
    organization_name: str | None
    sector_id: UUID
    region_id: UUID
    status: ProjectStatus
    invested_amount: int
    fund_share_percent: float
    planned_jobs: int
    investment_date: date
    planned_exit_date: date
    exited_at: date | None
    exit_note: str | None
    signals: list[Signal]
    overdue_obligations: int
    breached_obligations: int
    released_amount: int
    overdue_reports: int


class ProjectDetail(ProjectRead):
    metrics: list[MetricRead]
    signal_threshold_percent: float


class MetricWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    period: str = Field(pattern=PERIOD_PATTERN)
    metric: MetricKind
    plan_value: int | None = None
    fact_value: int | None = None

    @model_validator(mode="after")
    def _only_profit_is_negative(self) -> Self:
        lowest = min(self.plan_value or 0, self.fact_value or 0)
        if self.metric != MetricKind.NET_PROFIT and lowest < 0:
            msg = "only net profit may be negative"
            raise ValueError(msg)
        return self


class MetricsWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[MetricWrite] = Field(min_length=1, max_length=60)


class ExitWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    exited_at: date
    exit_note: str = Field(min_length=3, max_length=2000)


class ProjectFilters(BaseModel):
    status: ProjectStatus | None = None
    sector_id: UUID | None = None
    region_id: UUID | None = None


class Breakdown(BaseModel):
    id: UUID
    projects: int
    invested_amount: int


class SignalledProject(BaseModel):
    id: UUID
    title: str
    signals: int
    obligations: int
    reports: int


class PortfolioSummary(BaseModel):
    projects_total: int
    active: int
    exited: int
    invested_amount: int
    released_amount: int
    planned_jobs: int
    fact_jobs: int
    by_sector: list[Breakdown]
    by_region: list[Breakdown]
    with_signals: list[SignalledProject]


class PublicBreakdown(BaseModel):
    id: UUID
    projects: int


class PublicPortfolio(BaseModel):
    projects_total: int
    invested_amount: int
    planned_jobs: int
    by_sector: list[PublicBreakdown]
    by_region: list[PublicBreakdown]
