from typing import Literal, Self

from pydantic import BaseModel, Field, model_validator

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
