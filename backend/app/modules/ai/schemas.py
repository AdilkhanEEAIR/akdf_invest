import re
from datetime import date
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

from app.core.returns import IrrReason
from app.modules.ai.model_math import PeriodStep
from app.modules.ai.model_reading import PeriodCheck, RowProblem

INDICATOR_NAMES = (
    "requested_amount",
    "total_project_cost",
    "sector",
    "new_jobs_count",
    "implementation_months",
    "investment_term_months",
    "projected_annual_revenue",
    "payback_months",
)


class Evidence(BaseModel):
    unit: str | None = Field(default=None, max_length=30)
    quote: str | None = Field(default=None, max_length=400)
    page: int | None = Field(default=None, ge=1)
    confidence: float = Field(default=0, ge=0, le=1)

    def _require_evidence(self, value: object) -> None:
        if value is not None and (not self.quote or self.page is None):
            msg = "a found value needs a quote and a page"
            raise ValueError(msg)


class NumberIndicator(Evidence):
    value: float | None = None

    @model_validator(mode="after")
    def _evidence(self) -> Self:
        self._require_evidence(self.value)
        return self


class TextIndicator(Evidence):
    value: str | None = Field(default=None, max_length=100)

    @model_validator(mode="after")
    def _evidence(self) -> Self:
        self._require_evidence(self.value)
        return self


class ExtractedIndicators(BaseModel):
    requested_amount: NumberIndicator
    total_project_cost: NumberIndicator
    sector: TextIndicator
    new_jobs_count: NumberIndicator
    implementation_months: NumberIndicator
    investment_term_months: NumberIndicator
    projected_annual_revenue: NumberIndicator
    payback_months: NumberIndicator


class IndicatorRead(BaseModel):
    value: float | str | None
    unit: str | None
    quote: str | None
    page: int | None
    confidence: float
    verified: bool


class ExtractionResult(BaseModel):
    indicators: dict[str, IndicatorRead]
    conflicts: list[str]
    chunk_count: int


class ProhibitedSignal(BaseModel):
    category: str = Field(max_length=50)
    quote: str = Field(min_length=1, max_length=400)
    confidence: float = Field(ge=0, le=1)


class Classification(BaseModel):
    sector_code: str | None = Field(default=None, max_length=50)
    sector_confidence: float = Field(default=0, ge=0, le=1)
    signals: list[ProhibitedSignal] = Field(default_factory=list, max_length=10)


class SignalRead(BaseModel):
    category: str
    quote: str
    confidence: float
    verified: bool


class ClassificationResult(BaseModel):
    sector_code: str | None
    sector_confidence: float
    form_sector_code: str | None
    matches_form: bool | None
    signals: list[SignalRead]


ComparisonStatus = Literal["match", "mismatch", "missing_in_document", "not_comparable"]


class ComparisonRow(BaseModel):
    field: str
    form_value: float | str | None
    document_value: float | str | None
    unit: str | None
    status: ComparisonStatus
    deviation_percent: float | None
    quote: str | None
    page: int | None
    verified: bool
    explanation: str | None = None


class ComparisonResult(BaseModel):
    tolerance_percent: float
    rows: list[ComparisonRow]
    explanations_available: bool


class Explanation(BaseModel):
    field: str = Field(max_length=50)
    explanation: str = Field(min_length=1, max_length=400)


class Explanations(BaseModel):
    explanations: list[Explanation] = Field(default_factory=list, max_length=10)


class Weakness(BaseModel):
    text: str = Field(min_length=1, max_length=300)
    severity: Literal["low", "medium", "high"]


class Summary(BaseModel):
    summary: str = Field(min_length=1, max_length=1200)
    strengths: list[str] = Field(default_factory=list, max_length=8)
    weaknesses: list[Weakness] = Field(default_factory=list, max_length=8)
    questions: list[str] = Field(default_factory=list, max_length=8)


ModelRowName = Literal["revenue", "operating_costs", "capital_costs", "net_profit", "net_cash_flow"]


class ModelRange(BaseModel):
    sheet: str = Field(max_length=100)
    range: str = Field(max_length=60)


class ModelRow(ModelRange):
    multiplier: Literal[1, 1000, 1000000]


class ModelRows(BaseModel):
    step: PeriodStep | None
    periods: ModelRange | None
    revenue: ModelRow | None
    operating_costs: ModelRow | None
    capital_costs: ModelRow | None
    net_profit: ModelRow | None
    net_cash_flow: ModelRow | None


class RowRead(BaseModel):
    name: ModelRowName
    problem: RowProblem | None
    sheet: str | None
    range: str | None
    multiplier: int | None
    values: list[float]


class FlowIndicators(BaseModel):
    irr_percent: float | None
    irr_reason: IrrReason | None
    payback_months: float | None
    total: float


ScenarioCode = Literal["revenue_down", "costs_up", "late_launch"]


class ScenarioRead(BaseModel):
    code: ScenarioCode
    result: FlowIndicators | None


BaseProblem = Literal["rows_missing", "step_unknown", "periods_broken"]
FlowSource = Literal["row", "calculated"]


FormField = Literal["projected_annual_revenue", "projected_annual_net_profit"]


class FormCheck(BaseModel):
    field: FormField
    form_value: float | None
    model_value: float | None
    status: ComparisonStatus
    deviation_percent: float | None


class FinancialModelResult(BaseModel):
    document_id: UUID
    truncated: bool
    step: PeriodStep | None
    periods: PeriodCheck
    rows: list[RowRead]
    flow_source: FlowSource | None
    problem: BaseProblem | None
    base: FlowIndicators | None
    scenarios: list[ScenarioRead]
    minimum_irr_percent: float
    below_minimum: bool | None
    tolerance_percent: float
    form: list[FormCheck]


ColumnNumber = Annotated[int, Field(ge=1, le=30)]


class StatementColumns(BaseModel):
    date: ColumnNumber | None
    credit: ColumnNumber | None
    debit: ColumnNumber | None
    amount: ColumnNumber | None
    balance: ColumnNumber | None
    counterparty: ColumnNumber | None


StatementProblem = Literal["no_table", "columns_not_found", "period_too_long"]
StatementCurrency = Literal["USD", "KGS", "EUR", "RUB"]
StatementFormReason = Literal["no_form_value", "currency", "short_period"]
Reconciliation = Literal["match", "mismatch", "unknown"]


class StatementPeriod(BaseModel):
    start: date
    end: date


class MonthTurnover(BaseModel):
    month: str
    credit: float
    debit: float


class TopPayer(BaseModel):
    name: str
    amount: float
    share_percent: float


class StatementForm(BaseModel):
    form_value: float | None
    statement_value: float | None
    status: ComparisonStatus
    deviation_percent: float | None
    reason: StatementFormReason | None


class BankStatementResult(BaseModel):
    document_id: UUID
    problem: StatementProblem | None = None
    currency: StatementCurrency | None = None
    period: StatementPeriod | None = None
    operations: int = 0
    months: list[MonthTurnover] = []
    credit: float = 0
    debit: float = 0
    opening: float | None = None
    closing: float | None = None
    reconciliation: Reconciliation = "unknown"
    difference: float | None = None
    empty_months: int = 0
    top_payer: TopPayer | None = None
    payers: int = 0
    other_tables: int = 0
    form: StatementForm | None = None
    tolerance_percent: float


SectionStatus = Literal["present", "partial", "missing", "unverified"]


class PlanSection(BaseModel):
    code: str = Field(max_length=30)
    status: Literal["present", "partial", "missing"]
    quote: str | None = Field(default=None, max_length=400)
    page: int | None = Field(default=None, ge=1)
    lacks: str | None = Field(default=None, max_length=300)


class PlanSections(BaseModel):
    sections: list[PlanSection] = Field(max_length=20)


class SectionRead(BaseModel):
    code: str
    status: SectionStatus
    quote: str | None
    page: int | None
    lacks: str | None


class SectionCounts(BaseModel):
    present: int
    partial: int
    missing: int
    unverified: int


class CompletenessResult(BaseModel):
    sections: list[SectionRead]
    counts: SectionCounts
    chunk_count: int


DECISION_WORDS = re.compile(r"\b(одобрить|отклонить|отказать)\b", re.IGNORECASE)
DraftPoint = Annotated[str, Field(min_length=1, max_length=300)]
DraftField = Literal["summary", "strengths", "risks", "conditions"]
DraftPart = Literal["comparison", "risk", "financial_model", "completeness"]


class ConclusionDraft(BaseModel):
    summary: str = Field(min_length=50, max_length=1500)
    strengths: list[DraftPoint] = Field(max_length=6)
    risks: list[DraftPoint] = Field(max_length=6)
    conditions: list[DraftPoint] = Field(max_length=5)

    @model_validator(mode="after")
    def _no_decision(self) -> Self:
        texts = (self.summary, *self.strengths, *self.risks, *self.conditions)
        if any(DECISION_WORDS.search(text) for text in texts):
            msg = "the draft must not advise a decision: remove «одобрить», «отклонить», «отказать»"
            raise ValueError(msg)
        return self


class UnverifiedNumber(BaseModel):
    field: DraftField
    text: str


class DraftResult(BaseModel):
    summary: str
    strengths: list[str]
    risks: list[str]
    conditions: list[str]
    unverified: list[UnverifiedNumber]
    missing: list[DraftPart]
