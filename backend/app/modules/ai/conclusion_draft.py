from dataclasses import dataclass
from typing import get_args

from pydantic import BaseModel

from app.modules.ai.draft_numbers import unsupported_numbers, written_numbers
from app.modules.ai.financial_model import (
    COSTS_GROWTH,
    LAUNCH_DELAY_MONTHS,
    REVENUE_DROP,
)
from app.modules.ai.prompts import conclusion_draft as prompt
from app.modules.ai.schemas import (
    ComparisonResult,
    CompletenessResult,
    ConclusionDraft,
    DraftField,
    DraftPart,
    DraftResult,
    FinancialModelResult,
    FlowIndicators,
    UnverifiedNumber,
)
from app.modules.ai.types import LLMGateway, LLMRequest, LLMTask
from app.modules.applications.public import ApplicationFacts

MONTHS_IN_YEAR = 12
MONEY = "USD"
MONTHS = "months"
JOBS = "jobs"
FORM_FIELDS = (
    ("Title", "title", ""),
    ("Sector", "sector_code", ""),
    ("Description", "description", ""),
    ("Goals", "goals", ""),
    ("Total project cost", "total_project_cost", MONEY),
    ("Requested from the fund", "requested_amount", MONEY),
    ("Own contribution", "own_contribution", MONEY),
    ("New jobs", "new_jobs_count", JOBS),
    ("Implementation", "implementation_months", MONTHS),
    ("Investment term", "investment_term_months", MONTHS),
    ("Payback", "payback_months", MONTHS),
    ("Current annual revenue", "current_annual_revenue", MONEY),
    ("Projected annual revenue", "projected_annual_revenue", MONEY),
    ("Projected annual net profit", "projected_annual_net_profit", MONEY),
)
SCENARIOS = {
    "revenue_down": f"revenue is {REVENUE_DROP:.0%} lower",
    "costs_up": f"operating costs are {COSTS_GROWTH:.0%} higher",
    "late_launch": f"launch is {LAUNCH_DELAY_MONTHS} months later",
}


def amount(value: float | str | None, unit: str | None = None) -> str:
    if value is None:
        return "not stated"
    if isinstance(value, str):
        return value
    text = f"{value:,.2f}".rstrip("0").rstrip(".").replace(",", " ")
    if unit == MONTHS and value and value % MONTHS_IN_YEAR == 0:
        return f"{text} months ({value / MONTHS_IN_YEAR:.0f} years)"
    return f"{text} {unit}" if unit else text


def percent(value: float | None) -> str:
    return "not stated" if value is None else f"{value:.2f}".rstrip("0").rstrip(".") + "%"


def _flow(flow: FlowIndicators | None) -> str:
    if flow is None:
        return "not calculated"
    irr = percent(flow.irr_percent) if flow.irr_percent is not None else "not defined"
    payback = "not reached" if flow.payback_months is None else amount(flow.payback_months, MONTHS)
    return f"IRR {irr}, payback {payback}"


@dataclass(frozen=True)
class DraftInput:
    facts: ApplicationFacts
    rules: list[str]
    comparison: ComparisonResult | None
    risk_band: str | None
    model: FinancialModelResult | None
    completeness: CompletenessResult | None

    def _form(self) -> list[str]:
        values = self.facts.model_dump()
        lines = [f"{label}: {amount(values.get(key), unit)}" for label, key, unit in FORM_FIELDS]
        total = self.facts.total_project_cost
        if total:
            shares = (
                ("Share of the fund in the project cost", self.facts.requested_amount),
                ("Share of the own contribution", self.facts.own_contribution),
            )
            lines += [
                f"{label}: {percent(value / total * 100)}"
                for label, value in shares
                if value is not None
            ]
        return lines

    def _comparison(self) -> list[str]:
        if self.comparison is None:
            return []
        lines = [f"Allowed deviation: {percent(self.comparison.tolerance_percent)}"]
        for row in self.comparison.rows:
            line = (
                f"{row.field}: {row.status}, form {amount(row.form_value, row.unit)}, "
                f"business plan {amount(row.document_value, row.unit)}"
            )
            if row.deviation_percent:
                line += f", deviation {percent(abs(row.deviation_percent))}"
            lines.append(line)
        return lines

    def _model(self) -> list[str]:
        if self.model is None:
            return []
        if self.model.base is None:
            return [f"The indicators could not be calculated: {self.model.problem}"]
        lines = [
            f"Base case: {_flow(self.model.base)}",
            f"Minimum IRR: {percent(self.model.minimum_irr_percent)}",
        ]
        lines += [
            f"If {SCENARIOS[item.code]}: {_flow(item.result)}" for item in self.model.scenarios
        ]
        lines += [
            f"{item.field}: {item.status}, form {amount(item.form_value, MONEY)}, "
            f"model {amount(item.model_value, MONEY)}"
            + (
                f", deviation {percent(abs(item.deviation_percent))}"
                if item.deviation_percent
                else ""
            )
            for item in self.model.form
        ]
        return lines

    def _completeness(self) -> list[str]:
        if self.completeness is None:
            return []
        total = len(self.completeness.sections)
        lines = [f"Sections present: {self.completeness.counts.present} of {total}"]
        lines += [
            f"{section.code}: {section.status}" + (f", {section.lacks}" if section.lacks else "")
            for section in self.completeness.sections
            if section.status != "present"
        ]
        return lines

    def user(self) -> str:
        return prompt.build_user(
            [
                ("Application form", self._form()),
                ("Fund rules", self.rules),
                ("Form against the business plan", self._comparison()),
                ("Risk level", [self.risk_band] if self.risk_band else []),
                ("Financial model", self._model()),
                ("Business plan sections", self._completeness()),
            ]
        )

    def missing(self) -> list[DraftPart]:
        parts: dict[DraftPart, object] = {
            "comparison": self.comparison,
            "risk": self.risk_band,
            "financial_model": self.model and self.model.base,
            "completeness": self.completeness,
        }
        return [part for part, value in parts.items() if value is None]


class Drafted(BaseModel):
    result: DraftResult
    provider: str
    model: str


def checked(draft: ConclusionDraft, source: str, missing: list[DraftPart]) -> DraftResult:
    allowed = written_numbers(source)
    unverified = []
    fields: tuple[DraftField, ...] = get_args(DraftField)
    for field in fields:
        value: str | list[str] = getattr(draft, field)
        text = value if isinstance(value, str) else "\n".join(value)
        unverified += [
            UnverifiedNumber(field=field, text=number)
            for number in unsupported_numbers(text, allowed)
        ]
    return DraftResult(**draft.model_dump(), unverified=unverified, missing=missing)


def draft_conclusion(gateway: LLMGateway, data: DraftInput, *, use_cache: bool = True) -> Drafted:
    user = data.user()
    request = LLMRequest(
        task=LLMTask.CONCLUSION_DRAFT,
        prompt_version=prompt.PROMPT_VERSION,
        system=prompt.SYSTEM,
        user=user,
        max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
        application_id=data.facts.id,
        use_cache=use_cache,
    )
    answer = gateway.complete(request, ConclusionDraft)
    return Drafted(
        result=checked(answer.data, user, data.missing()),
        provider=answer.provider,
        model=answer.model,
    )
