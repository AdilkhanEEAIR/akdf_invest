from dataclasses import dataclass, field
from typing import get_args
from uuid import UUID

from pydantic import BaseModel

from app.modules.ai.comparison import deviation_status
from app.modules.ai.model_math import (
    PeriodStep,
    delayed_launch,
    first_full_year,
    internal_rate,
    payback_months,
)
from app.modules.ai.model_reading import (
    PeriodCheck,
    RowError,
    RowProblem,
    aligned,
    check_periods,
    numbers,
    read_line,
    sheets_text,
)
from app.modules.ai.prompts import model_rows as prompt
from app.modules.ai.schemas import (
    BaseProblem,
    FinancialModelResult,
    FlowIndicators,
    FlowSource,
    FormCheck,
    FormField,
    ModelRow,
    ModelRowName,
    ModelRows,
    RowRead,
    ScenarioRead,
)
from app.modules.ai.types import LLMGateway, LLMRequest, LLMTask
from app.modules.applications.public import ApplicationFacts
from app.modules.documents.public import (
    CellLine,
    SheetData,
    UnreadableWorkbookError,
    WorkbookTooLargeError,
    read_sheets,
)

MINIMUM_IRR_PERCENT = 8.0
REVENUE_DROP = 0.2
COSTS_GROWTH = 0.15
LAUNCH_DELAY_MONTHS = 6
ROW_NAMES: tuple[ModelRowName, ...] = get_args(ModelRowName)
BASE_ORDER: tuple[ModelRowName, ...] = (
    "net_cash_flow",
    "revenue",
    "operating_costs",
    "capital_costs",
    "net_profit",
)
COST_ROWS = frozenset({"operating_costs", "capital_costs"})


class ModelFileError(Exception):
    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


@dataclass(frozen=True)
class ModelInput:
    document_id: UUID
    facts: ApplicationFacts
    tolerance_percent: float


@dataclass
class ReadRows:
    lines: dict[ModelRowName, CellLine] = field(default_factory=dict)
    values: dict[ModelRowName, list[float]] = field(default_factory=dict)
    problems: dict[ModelRowName, RowProblem] = field(default_factory=dict)

    def reject(self, name: ModelRowName, problem: RowProblem) -> None:
        self.problems[name] = problem
        self.lines.pop(name, None)
        self.values.pop(name, None)

    @property
    def base(self) -> CellLine | None:
        return next((self.lines[name] for name in BASE_ORDER if name in self.lines), None)


def open_sheets(content: bytes) -> list[SheetData]:
    try:
        sheets = read_sheets(content)
    except WorkbookTooLargeError as error:
        raise ModelFileError("ai.file_too_large") from error
    except UnreadableWorkbookError as error:
        raise ModelFileError("ai.file_unreadable") from error
    formulas = [cell for sheet in sheets for cell in sheet.cells.values() if cell.formula]
    if formulas and all(cell.value is None for cell in formulas):
        raise ModelFileError("ai.file_without_values")
    return sheets


def read_rows(sheets: list[SheetData], answer: ModelRows) -> ReadRows:
    read = ReadRows()
    for name in ROW_NAMES:
        reference: ModelRow | None = getattr(answer, name)
        if reference is None:
            read.reject(name, RowProblem.NOT_FOUND)
            continue
        try:
            line = read_line(sheets, reference.sheet, reference.range)
            values = numbers(line, reference.multiplier)
        except RowError as error:
            read.reject(name, error.problem)
            continue
        read.lines[name] = line
        read.values[name] = (
            [-value for value in values] if name in COST_ROWS and sum(values) < 0 else values
        )
    base = read.base
    for name, line in list(read.lines.items()):
        if base is not None and not aligned(line, base):
            read.reject(name, RowProblem.MISALIGNED)
    return read


def _periods(sheets: list[SheetData], answer: ModelRows, base: CellLine | None) -> PeriodCheck:
    if answer.periods is None or answer.step is None or base is None:
        return PeriodCheck.UNKNOWN
    try:
        titles = read_line(sheets, answer.periods.sheet, answer.periods.range)
    except RowError:
        return PeriodCheck.UNKNOWN
    return check_periods(titles, answer.step) if aligned(titles, base) else PeriodCheck.UNKNOWN


def net_flow(
    values: dict[ModelRowName, list[float]],
) -> tuple[list[float], FlowSource] | None:
    if "net_cash_flow" in values:
        return values["net_cash_flow"], "row"
    if not {"revenue", "operating_costs", "capital_costs"} <= values.keys():
        return None
    lines = zip(values["revenue"], values["operating_costs"], values["capital_costs"], strict=True)
    return [revenue - costs - capital for revenue, costs, capital in lines], "calculated"


def flow_indicators(flows: list[float], step: PeriodStep) -> FlowIndicators:
    rate = internal_rate(flows, step)
    return FlowIndicators(
        irr_percent=rate.percent,
        irr_reason=rate.reason,
        payback_months=payback_months(flows, step),
        total=round(sum(flows), 2),
    )


def _reduced(flows: list[float], row: list[float] | None, share: float) -> list[float] | None:
    if row is None:
        return None
    return [flow - value * share for flow, value in zip(flows, row, strict=True)]


def stress_cases(
    flows: list[float], values: dict[ModelRowName, list[float]], step: PeriodStep
) -> list[ScenarioRead]:
    down = _reduced(flows, values.get("revenue"), REVENUE_DROP)
    costly = _reduced(flows, values.get("operating_costs"), COSTS_GROWTH)
    late = delayed_launch(flows, values.get("capital_costs"), step, LAUNCH_DELAY_MONTHS)
    return [
        ScenarioRead(code="revenue_down", result=flow_indicators(down, step) if down else None),
        ScenarioRead(code="costs_up", result=flow_indicators(costly, step) if costly else None),
        ScenarioRead(code="late_launch", result=flow_indicators(late, step)),
    ]


def form_checks(
    data: ModelInput, values: dict[ModelRowName, list[float]], step: PeriodStep | None
) -> list[FormCheck]:
    revenue = values.get("revenue", [])
    start = next((index for index, value in enumerate(revenue) if value > 0), None)
    pairs: tuple[tuple[FormField, ModelRowName, int | None], ...] = (
        ("projected_annual_revenue", "revenue", data.facts.projected_annual_revenue),
        ("projected_annual_net_profit", "net_profit", data.facts.projected_annual_net_profit),
    )
    checks = []
    for name, row, form in pairs:
        found = (
            None
            if start is None or step is None or row not in values
            else first_full_year(values[row], start, step)
        )
        known = None if form is None else float(form)
        status, deviation = deviation_status(known, found, data.tolerance_percent)
        checks.append(
            FormCheck(
                field=name,
                form_value=known,
                model_value=found,
                status=status,
                deviation_percent=deviation,
            )
        )
    return checks


def _row_reads(answer: ModelRows, read: ReadRows) -> list[RowRead]:
    rows = []
    for name in ROW_NAMES:
        reference: ModelRow | None = getattr(answer, name)
        rows.append(
            RowRead(
                name=name,
                problem=read.problems.get(name),
                sheet=reference.sheet if reference else None,
                range=reference.range if reference else None,
                multiplier=reference.multiplier if reference else None,
                values=read.values.get(name, []),
            )
        )
    return rows


def _problem(
    flow: tuple[list[float], FlowSource] | None, step: PeriodStep | None, periods: PeriodCheck
) -> BaseProblem | None:
    if flow is None:
        return "rows_missing"
    if step is None:
        return "step_unknown"
    return "periods_broken" if periods == PeriodCheck.BROKEN else None


def calculate(
    data: ModelInput, sheets: list[SheetData], answer: ModelRows, *, truncated: bool
) -> FinancialModelResult:
    read = read_rows(sheets, answer)
    periods = _periods(sheets, answer, read.base)
    flow = net_flow(read.values)
    problem = _problem(flow, answer.step, periods)
    base: FlowIndicators | None = None
    scenarios: list[ScenarioRead] = []
    if flow is not None and answer.step is not None and problem is None:
        base = flow_indicators(flow[0], answer.step)
        scenarios = stress_cases(flow[0], read.values, answer.step)
    rate = base.irr_percent if base else None
    trusted = answer.step if periods != PeriodCheck.BROKEN else None
    return FinancialModelResult(
        document_id=data.document_id,
        truncated=truncated,
        step=answer.step,
        periods=periods,
        rows=_row_reads(answer, read),
        flow_source=flow[1] if flow else None,
        problem=problem,
        base=base,
        scenarios=scenarios,
        minimum_irr_percent=MINIMUM_IRR_PERCENT,
        below_minimum=None if rate is None else rate < MINIMUM_IRR_PERCENT,
        tolerance_percent=data.tolerance_percent,
        form=form_checks(data, read.values, trusted),
    )


class ModelRead(BaseModel):
    result: FinancialModelResult
    provider: str
    model: str


def read_model(
    gateway: LLMGateway, data: ModelInput, content: bytes, *, use_cache: bool = True
) -> ModelRead:
    sheets = open_sheets(content)
    shown = sheets_text(sheets)
    answer = gateway.complete(
        LLMRequest(
            task=LLMTask.MODEL_ROWS,
            prompt_version=prompt.PROMPT_VERSION,
            system=prompt.SYSTEM,
            user=prompt.build_user(shown.sheets, truncated=shown.truncated),
            max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
            application_id=data.facts.id,
            use_cache=use_cache,
        ),
        ModelRows,
    )
    return ModelRead(
        result=calculate(data, sheets, answer.data, truncated=shown.truncated),
        provider=answer.provider,
        model=answer.model,
    )
