from datetime import date, datetime
from typing import Any, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.modules.applications.models import (
    ApplicationSource,
    ApplicationStatus,
    DecisionOutcome,
    ExitStrategy,
    FinancingType,
    InfoRequestStatus,
    Recommendation,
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


class CurrentStage(BaseModel):
    code: str | None = None
    name: str
    position: int
    total: int
    steps: list[str] = []
    started_at: datetime | None = None
    due_at: datetime | None = None
    is_overdue: bool | None = None
    is_paused: bool | None = None


class RouteStage(BaseModel):
    code: str
    name: str
    status: str
    working_days: int


class StageRecord(BaseModel):
    position: int
    code: str
    name: str
    started_at: datetime
    due_at: datetime
    finished_at: datetime | None
    paused_at: datetime | None
    paused_working_days: int
    outcome: str | None
    note: str | None
    is_overdue: bool


class StagesRead(BaseModel):
    route: list[RouteStage]
    items: list[StageRecord]
    current: CurrentStage | None


class StageAction(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    version: int
    note: str | None = Field(default=None, max_length=2000)


class ApplicationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    number: str | None
    status: ApplicationStatus
    source: ApplicationSource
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
    current_stage: CurrentStage | None = None


class VotingMark(BaseModel):
    voted: int
    members: int
    can_vote: bool
    my_vote: str | None


class ApplicationListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    number: str | None
    title: str | None
    status: ApplicationStatus
    source: ApplicationSource
    organization_id: UUID
    organization_name: str | None = None
    sector_id: UUID | None
    project_region_id: UUID | None
    requested_amount: int | None
    assigned_analyst_id: UUID | None
    assigned_analyst_name: str | None = None
    rule_overall: str | None = None
    submitted_at: datetime | None
    decision_due_at: datetime | None
    created_at: datetime
    current_stage: CurrentStage | None = None
    voting: VotingMark | None = None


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


class CommentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    body: str = Field(min_length=1, max_length=4000)


class CommentRead(BaseModel):
    id: UUID
    author_id: UUID
    author_name: str
    body: str
    created_at: datetime


class ConclusionWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    recommendation: Recommendation
    summary: str = Field(min_length=50, max_length=5000)
    strengths: str | None = Field(default=None, max_length=5000)
    risks: str | None = Field(default=None, max_length=5000)
    conditions: str | None = Field(default=None, max_length=5000)
    proposed_amount: int | None = Field(default=None, gt=0, le=MAX_AMOUNT)
    proposed_share_percent: float | None = Field(default=None, gt=0, le=100)
    proposed_rationale: str | None = Field(default=None, min_length=20, max_length=5000)
    from_draft: bool = False

    @model_validator(mode="after")
    def _conditions_for_conditional_approval(self) -> Self:
        if self.recommendation == Recommendation.APPROVE_WITH_CONDITIONS and not self.conditions:
            msg = "conditions are required for a conditional approval"
            raise ValueError(msg)
        return self


class ConclusionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    application_id: UUID
    author_id: UUID
    recommendation: Recommendation
    summary: str
    strengths: str | None
    risks: str | None
    conditions: str | None
    proposed_amount: int | None
    proposed_share_percent: float | None
    proposed_rationale: str | None
    updated_at: datetime


class DecisionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    outcome: DecisionOutcome
    rationale: str = Field(max_length=5000)
    approved_amount: int | None = Field(default=None, gt=0, le=MAX_AMOUNT)
    approved_share_percent: float | None = Field(default=None, gt=0, le=100)
    conditions: str | None = Field(default=None, max_length=5000)


class DecisionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    application_id: UUID
    decided_by_id: UUID | None
    voting_round_id: UUID | None
    outcome: DecisionOutcome
    rationale: str | None
    approved_amount: int | None
    approved_share_percent: float | None
    conditions: str | None
    created_at: datetime
    reasons: list[str] = Field(default_factory=list)
