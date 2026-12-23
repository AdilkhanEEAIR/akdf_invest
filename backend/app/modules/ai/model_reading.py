import re
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, datetime
from enum import StrEnum
from itertools import pairwise

from app.modules.ai.model_math import MONTHS_IN_YEAR, PERIODS_PER_YEAR, PeriodStep
from app.modules.documents.public import (
    CellLine,
    CellView,
    RangeError,
    SheetData,
    find_line,
)

SHEET_CHARS = 40_000
TEXT_CHARS = 80
SHOWN_NUMBERS = 3
WHOLE_NUMBER = re.compile(r"\d+")
YEARS = range(1900, 2201)
YEAR_AND_PART = 2


class RowProblem(StrEnum):
    NOT_FOUND = "not_found"
    SHEET_MISSING = "sheet_missing"
    RANGE_INVALID = "range_invalid"
    OUTSIDE_SHEET = "outside_sheet"
    NOT_NUMERIC = "not_numeric"
    NO_SAVED_VALUE = "no_saved_value"
    MISALIGNED = "misaligned"


class RowError(Exception):
    def __init__(self, problem: RowProblem) -> None:
        super().__init__(problem.value)
        self.problem = problem


class PeriodCheck(StrEnum):
    CONSECUTIVE = "consecutive"
    BROKEN = "broken"
    UNKNOWN = "unknown"


def _number(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return float(value)


def _numbers_text(run: list[CellView]) -> str:
    values = [f"{number:g}" for cell in run if (number := _number(cell.value)) is not None]
    if len(values) > SHOWN_NUMBERS + 1:
        values = [*values[:SHOWN_NUMBERS], "...", values[-1]]
    place = run[0].coordinate if len(run) == 1 else f"{run[0].coordinate}:{run[-1].coordinate}"
    return f"{place} = {', '.join(values)}"


def _text_of(cell: CellView) -> str:
    value = cell.value
    if value is None:
        return f"{cell.coordinate} (formula without a saved value)"
    shown = value.isoformat()[:10] if isinstance(value, date) else str(value)
    return f'{cell.coordinate} "{" ".join(shown.split())[:TEXT_CHARS]}"'


def _row_text(cells: list[CellView]) -> str:
    parts: list[str] = []
    run: list[CellView] = []
    for cell in cells:
        numeric = _number(cell.value) is not None
        if run and not (numeric and cell.column == run[-1].column + 1):
            parts.append(_numbers_text(run))
            run = []
        if numeric:
            run.append(cell)
        else:
            parts.append(_text_of(cell))
    if run:
        parts.append(_numbers_text(run))
    return "; ".join(parts)


@dataclass(frozen=True)
class SheetsText:
    sheets: list[tuple[str, list[str]]]
    truncated: bool


def _fit(lines: Iterator[str], limit: int) -> tuple[list[str], int, bool]:
    kept: list[str] = []
    size = 0
    for line in lines:
        if size + len(line) + 1 > limit:
            return kept, size, True
        kept.append(line)
        size += len(line) + 1
    return kept, size, False


def sheets_text(sheets: list[SheetData], limit: int = SHEET_CHARS) -> SheetsText:
    left = limit
    truncated = False
    kept: dict[str, list[str]] = {}
    by_size = sorted(sheets, key=lambda sheet: len(sheet.cells))
    for position, sheet in enumerate(by_size):
        share = left // (len(by_size) - position)
        lines, size, cut = _fit(
            (_row_text(cells) for cells in sheet.rows()), max(share - len(sheet.name) - 10, 0)
        )
        kept[sheet.name] = lines
        left -= size + len(sheet.name) + 10
        truncated = truncated or cut
    return SheetsText([(sheet.name, kept[sheet.name]) for sheet in sheets], truncated)


def read_line(sheets: list[SheetData], name: str, reference: str) -> CellLine:
    prefix, _, address = reference.rpartition("!")
    try:
        return find_line(sheets, name or prefix.strip("'"), address)
    except RangeError as error:
        raise RowError(RowProblem(error.problem.value)) from error


def numbers(line: CellLine, multiplier: int) -> list[float]:
    if all(cell is None for cell in line.cells):
        raise RowError(RowProblem.NOT_NUMERIC)
    result = []
    for cell in line.cells:
        if cell is None:
            result.append(0.0)
            continue
        if cell.value is None:
            raise RowError(RowProblem.NO_SAVED_VALUE)
        value = _number(cell.value)
        if value is None:
            raise RowError(RowProblem.NOT_NUMERIC)
        result.append(value * multiplier)
    return result


def aligned(line: CellLine, base: CellLine) -> bool:
    if line.horizontal != base.horizontal or len(line.cells) != len(base.cells):
        return False
    if line.sheet != base.sheet:
        return True
    if base.horizontal:
        return line.first_column == base.first_column
    return line.first_row == base.first_row


def _period_index(value: object, step: PeriodStep) -> int | None:
    per_year = PERIODS_PER_YEAR[step]
    if isinstance(value, datetime | date):
        return value.year * per_year + (value.month - 1) * per_year // MONTHS_IN_YEAR
    if isinstance(value, float) and not value.is_integer():
        return None
    text = str(int(value)) if isinstance(value, float) else str(value)
    found = [int(digits) for digits in WHOLE_NUMBER.findall(text)]
    if len(found) == 1:
        return found[0]
    years = [number for number in found if number in YEARS]
    if len(found) != YEAR_AND_PART or len(years) != 1:
        return None
    if step == PeriodStep.YEAR:
        return years[0]
    [part] = [number for number in found if number not in YEARS]
    return years[0] * per_year + part


def check_periods(line: CellLine, step: PeriodStep) -> PeriodCheck:
    titles = [cell.value for cell in line.cells if cell is not None]
    if len(titles) != len(line.cells):
        return PeriodCheck.UNKNOWN
    indexes = [_period_index(title, step) for title in titles]
    known = [index for index in indexes if index is not None]
    if not known:
        return PeriodCheck.UNKNOWN
    if len(known) != len(indexes):
        return PeriodCheck.BROKEN
    if all(after - before == 1 for before, after in pairwise(known)):
        return PeriodCheck.CONSECUTIVE
    if len(set(known)) == 1 or step != PeriodStep.YEAR:
        return PeriodCheck.UNKNOWN
    return PeriodCheck.BROKEN
