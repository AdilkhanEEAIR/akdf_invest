from dataclasses import dataclass
from typing import Literal

from app.demo.xlsx import Cell, ExternalBook, Formula, Sheet, build_xlsx, column_name

ModelKind = Literal["healthy", "weak", "broken"]

FIRST_YEAR = 2027
TAX_PERCENT = 10
YEARS = 9
HEALTHY_BUILDING = 2


@dataclass(frozen=True)
class ModelInputs:
    investments: tuple[int, ...]
    revenue: int
    costs: int
    depreciation: int
    growth_percent: int


def _assumptions(inputs: ModelInputs) -> Sheet:
    return Sheet(
        "Assumptions",
        [
            ["Assumption", "Value"],
            ["Revenue in the first full year, USD", inputs.revenue],
            ["Operating costs in the first full year, USD", inputs.costs],
            ["Annual growth, percent", inputs.growth_percent],
            ["Annual depreciation, USD", inputs.depreciation],
            ["Profit tax, percent", TAX_PERCENT],
        ],
    )


def _project(inputs: ModelInputs) -> Sheet:
    rows: list[list[Cell]] = [
        ["Indicator, USD"],
        ["Revenue"],
        ["Operating costs"],
        ["Depreciation"],
        ["Profit before tax"],
        ["Profit tax"],
        ["Net profit"],
        ["Investments"],
        ["Net cash flow"],
    ]
    revenue = costs = 0.0
    start = len(inputs.investments)
    for index in range(YEARS):
        column, previous = column_name(index + 1), column_name(index)
        working = index >= start
        first = index == start
        growth = 1 + inputs.growth_percent / 100
        if working:
            revenue = inputs.revenue if first else round(revenue * growth, 2)
            costs = inputs.costs if first else round(costs * growth, 2)
        depreciation = inputs.depreciation if working else 0
        before_tax = round(revenue - costs - depreciation, 2)
        tax = round(max(before_tax, 0) * TAX_PERCENT / 100, 2)
        invested = inputs.investments[index] if index < start else 0
        grown = f"ROUND({previous}{{row}}*(1+Assumptions!$B$4/100),2)"
        lines: list[Cell] = [
            FIRST_YEAR + index,
            Formula("Assumptions!$B$2" if first else grown.format(row=2), revenue)
            if working
            else 0,
            Formula("Assumptions!$B$3" if first else grown.format(row=3), costs) if working else 0,
            Formula("Assumptions!$B$5", depreciation) if working else 0,
            Formula(f"{column}2-{column}3-{column}4", before_tax),
            Formula(f"ROUND(MAX({column}5,0)*Assumptions!$B$6/100,2)", tax),
            Formula(f"{column}5-{column}6", round(before_tax - tax, 2)),
            invested,
            Formula(
                f"{column}2-{column}3-{column}6-{column}8",
                round(revenue - costs - tax - invested, 2),
            ),
        ]
        for row, value in zip(rows, lines, strict=True):
            row.append(value)
    return Sheet("Project", rows)


def healthy_model(total_cost: int, revenue: int, profit: int) -> bytes:
    building = total_cost * 6 // 10
    depreciation = total_cost // 10
    before_tax = round(profit * 100 / (100 - TAX_PERCENT))
    inputs = ModelInputs(
        investments=(building, total_cost - building),
        revenue=revenue,
        costs=revenue - depreciation - before_tax,
        depreciation=depreciation,
        growth_percent=4,
    )
    return build_xlsx([_assumptions(inputs), _project(inputs)])


def weak_model() -> bytes:
    inputs = ModelInputs(
        investments=(500_000, 600_000),
        revenue=500_000,
        costs=311_667,
        depreciation=55_000,
        growth_percent=1,
    )
    return build_xlsx([_assumptions(inputs), _project(inputs)])


BROKEN_REVENUE = (0, 650, 900, 950, 1000, 1050)
BROKEN_COSTS = (0, 480, 610, 640, 670, 700)
BROKEN_PROFIT = (0, 70, 210, 230, 250, 270)
BROKEN_INVESTMENTS = (1000, 0, 0, 0, 0, 0)
BROKEN_FLOW = (-1000, 160, 260, 280, 300, 320)
BROKEN_YEAR = 3
LINKED_YEAR = 2


def broken_model() -> bytes:
    linked = f"{column_name(LINKED_YEAR + 1)}4"
    costs: list[Cell] = list(BROKEN_COSTS)
    costs[LINKED_YEAR] = Formula(f"[1]Costs!{linked}", BROKEN_COSTS[LINKED_YEAR])
    flow: list[Cell] = list(BROKEN_FLOW)
    flow[BROKEN_YEAR] = Formula("#REF!-E4-E6", "#REF!")
    model = Sheet(
        "Model",
        [
            ["Entertainment centre, thousand USD"],
            ["Indicator", *(FIRST_YEAR + index for index in range(len(BROKEN_REVENUE)))],
            ["Revenue", *BROKEN_REVENUE],
            ["Operating costs", *costs],
            ["Net profit", *BROKEN_PROFIT],
            ["Investments", *BROKEN_INVESTMENTS],
            ["Net cash flow", *flow],
        ],
    )
    draft = Sheet("Draft", [["Old revenue estimate", 700, 720, 740]], hidden=True)
    book = ExternalBook("centre-costs.xlsx", "Costs", {linked: float(BROKEN_COSTS[LINKED_YEAR])})
    return build_xlsx([model, draft], book)
