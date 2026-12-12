from datetime import date, datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.modules.applications.models import (
    ApplicationStatus,
    ExitStrategy,
    FinancingType,
    InfoRequestStatus,
    WizardStep,
)

MAX_AMOUNT = 1_000_000_000_000


class ProhibitedFlags(BaseModel):
    model_config = ConfigDict(extra="forbid")

    defense_dual_use: bool
    gambling: bool
    forced_or_child_labor: bool
    political_parties: bool


class ApplicationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    version: int = Field(ge=1)
    current_step: WizardStep | None = None
    title: str | None = Field(default=None, max_length=150)
    sector_id: UUID | None = None
    project_region_id: UUID | None = None
    description: str | None = Field(default=None, max_length=5000)
    goals: str | None = Field(default=None, max_length=2000)
    new_jobs_count: int | None = Field(default=None, ge=0, le=100_000)
    planned_start_date: date | None = None
    implementation_months: int | None = Field(default=None, ge=1, le=84)
    prohibited_flags: ProhibitedFlags | None = None
    financing_type: FinancingType | None = None
    total_project_cost: int | None = Field(default=None, ge=1_000, le=MAX_AMOUNT)
    requested_amount: int | None = Field(default=None, gt=0, le=MAX_AMOUNT)
    own_contribution: int | None = Field(default=None, ge=0, le=MAX_AMOUNT)
    other_financing: int | None = Field(default=None, ge=0, le=MAX_AMOUNT)
    investment_term_months: int | None = Field(default=None, ge=1, le=240)
    current_annual_revenue: int | None = Field(default=None, ge=0, le=MAX_AMOUNT)
    projected_annual_revenue: int | None = Field(default=None, gt=0, le=MAX_AMOUNT)
    projected_annual_net_profit: int | None = Field(default=None, ge=-MAX_AMOUNT, le=MAX_AMOUNT)
    payback_months: int | None = Field(default=None, ge=1, le=360)
    exit_strategy: ExitStrategy | None = None
    exit_strategy_note: str | None = Field(default=None, max_length=1000)


class ApplicationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    number: str | None
    status: ApplicationStatus
    current_step: WizardStep
    version: int
    fund_profile_id: UUID
    organization_id: UUID
    created_by_id: UUID
    assigned_analyst_id: UUID | None
    title: str | None
    sector_id: UUID | None
    project_region_id: UUID | None
    description: str | None
    goals: str | None
    new_jobs_count: int | None
    planned_start_date: date | None
    implementation_months: int | None
    prohibited_flags: dict[str, bool] | None
    financing_type: FinancingType | None
    total_project_cost: int | None
    requested_amount: int | None
    own_contribution: int | None
    other_financing: int
    investment_term_months: int | None
    current_annual_revenue: int | None
    projected_annual_revenue: int | None
    projected_annual_net_profit: int | None
    payback_months: int | None
    exit_strategy: ExitStrategy | None
    exit_strategy_note: str | None
    company_snapshot: dict[str, Any] | None
    consent_accepted_at: datetime | None
    submitted_at: datetime | None
    decision_due_at: datetime | None
    decided_at: datetime | None
    withdrawal_reason: str | None
    created_at: datetime
    updated_at: datetime


class ApplicationListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    number: str | None
    title: str | None
    status: ApplicationStatus
    organization_id: UUID
    sector_id: UUID | None
    requested_amount: int | None
    assigned_analyst_id: UUID | None
    submitted_at: datetime | None
    decision_due_at: datetime | None
    created_at: datetime


class StatusHistoryEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    transition_code: str
    from_status: ApplicationStatus | None
    to_status: ApplicationStatus
    actor_id: UUID | None
    actor_role: str
    comment: str | None
    created_at: datetime


class InfoRequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    message: str = Field(min_length=1, max_length=4000)
    due_at: datetime | None = None


class InfoRequestRespond(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    response_message: str = Field(min_length=1, max_length=4000)


class InfoRequestRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    application_id: UUID
    message: str
    due_at: datetime | None
    status: InfoRequestStatus
    response_message: str | None
    responded_at: datetime | None
    created_at: datetime
