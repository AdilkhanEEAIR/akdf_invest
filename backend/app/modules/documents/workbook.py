import io
import re
import zipfile
from collections.abc import Iterator
from dataclasses import dataclass, field
from enum import StrEnum
from itertools import chain

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter
from openpyxl.worksheet._read_only import ReadOnlyWorksheet

MAX_SHEETS = 50
MAX_CELLS = 200_000
MAX_VISITED = 2_000_000
MAX_PLACES = 10
MIN_FORMULA_PERCENT = 10
ERROR_VALUES = frozenset({"#REF!", "#DIV/0!", "#VALUE!", "#NAME?", "#NUM!"})
EXTERNAL_PART = re.compile(r"^xl/externalLinks/externalLink\d+\.xml$")
EXTERNAL_REFERENCE = re.compile(r"\[\d+\]")


class FindingCode(StrEnum):
    EXTERNAL_LINKS = "external_links"
    HIDDEN_SHEETS = "hidden_sheets"
    FORMULA_ERRORS = "formula_errors"
    MOSTLY_CONSTANTS = "mostly_constants"
    NO_CACHED_VALUES = "no_cached_values"
    TOO_LARGE = "too_large"


@dataclass(frozen=True)
class Finding:
    code: FindingCode
    count: int
    total: int | None = None
    places: tuple[str, ...] = ()

    def as_json(self) -> dict[str, object]:
        return {
            "code": self.code.value,
            "details": {"count": self.count, "total": self.total, "places": list(self.places)},
        }


class UnreadableWorkbookError(Exception):
    pass


class WorkbookTooLargeError(Exception):
    def __init__(self, count: int, limit: int) -> None:
        super().__init__(f"{count} > {limit}")
        self.count = count
        self.limit = limit


@dataclass(frozen=True)
class CellView:
    sheet: str
    row: int
    column: int
    formula: str | None
    value: object

    @property
    def coordinate(self) -> str:
        return f"{get_column_letter(self.column)}{self.row}"

    @property
    def address(self) -> str:
        return f"{self.sheet}!{self.coordinate}"

    @property
    def is_number(self) -> bool:
        return isinstance(self.value, int | float) and not isinstance(self.value, bool)


@dataclass
class Tally:
    numbers: int = 0
    formulas: int = 0
    saved: int = 0
    errors: list[str] = field(default_factory=list)
    external: list[str] = field(default_factory=list)

    def add(self, cell: CellView) -> None:
        if cell.formula is not None:
            self.formulas += 1
            self.saved += cell.value is not None
            if EXTERNAL_REFERENCE.search(cell.formula):
                self.external.append(cell.address)
        elif cell.is_number:
            self.numbers += 1
        if cell.value in ERROR_VALUES or "#REF!" in (cell.formula or ""):
            self.errors.append(cell.address)


def _formula_text(value: object) -> str:
    return str(getattr(value, "text", None) or value)


def _sheet_cells(
    name: str, formulas: ReadOnlyWorksheet, values: ReadOnlyWorksheet
) -> Iterator[CellView | int]:
    formulas.reset_dimensions()
    values.reset_dimensions()
    for formula_row, value_row in zip(formulas.iter_rows(), values.iter_rows(), strict=False):
        yield 1 + len(formula_row)
        for formula, value in zip(formula_row, value_row, strict=False):
            if formula.value is None:
                continue
            is_formula = formula.data_type == "f"
            yield CellView(
                sheet=name,
                row=formula.row,
                column=formula.column,
                formula=_formula_text(formula.value) if is_formula else None,
                value=value.value,
            )


class Workbook:
    def __init__(self, content: bytes) -> None:
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            names = archive.namelist()
        self.external_parts = sum(1 for name in names if EXTERNAL_PART.match(name))
        self._formulas = load_workbook(io.BytesIO(content), read_only=True)
        self._values = load_workbook(io.BytesIO(content), read_only=True, data_only=True)

    def __enter__(self) -> "Workbook":
        return self

    def __exit__(self, *_: object) -> None:
        self._formulas.close()
        self._values.close()

    @property
    def sheet_names(self) -> list[str]:
        return [str(sheet.title) for sheet in self._formulas.worksheets]

    @property
    def hidden_sheets(self) -> list[str]:
        return [
            str(sheet.title)
            for sheet in self._formulas.worksheets
            if sheet.sheet_state != "visible"
        ]

    def cells(self) -> Iterator[CellView]:
        if len(self.sheet_names) > MAX_SHEETS:
            raise WorkbookTooLargeError(len(self.sheet_names), MAX_SHEETS)
        found = visited = 0
        items = chain.from_iterable(
            _sheet_cells(str(formulas.title), formulas, self._values[formulas.title])
            for formulas in self._formulas.worksheets
        )
        for item in items:
            if isinstance(item, int):
                visited += item
                if visited > MAX_VISITED:
                    raise WorkbookTooLargeError(visited, MAX_VISITED)
                continue
            found += 1
            if found > MAX_CELLS:
                raise WorkbookTooLargeError(found, MAX_CELLS)
            yield item


def _places(items: list[str]) -> tuple[str, ...]:
    return tuple(items[:MAX_PLACES])


def _count_findings(tally: Tally) -> list[Finding]:
    findings = []
    if tally.errors:
        findings.append(
            Finding(FindingCode.FORMULA_ERRORS, len(tally.errors), places=_places(tally.errors))
        )
    total = tally.numbers + tally.formulas
    if total and tally.formulas * 100 < total * MIN_FORMULA_PERCENT:
        findings.append(Finding(FindingCode.MOSTLY_CONSTANTS, tally.formulas, total))
    if tally.formulas and not tally.saved:
        findings.append(Finding(FindingCode.NO_CACHED_VALUES, tally.formulas))
    return findings


def inspect_workbook(content: bytes) -> list[Finding]:
    tally = Tally()
    too_large: list[Finding] = []
    try:
        with Workbook(content) as workbook:
            hidden = workbook.hidden_sheets
            external_parts = workbook.external_parts
            try:
                for cell in workbook.cells():
                    tally.add(cell)
            except WorkbookTooLargeError as error:
                too_large = [Finding(FindingCode.TOO_LARGE, error.count, error.limit)]
    except Exception as error:
        raise UnreadableWorkbookError(str(error)) from error
    findings = []
    if external_parts:
        findings.append(
            Finding(FindingCode.EXTERNAL_LINKS, external_parts, places=_places(tally.external))
        )
    if hidden:
        findings.append(Finding(FindingCode.HIDDEN_SHEETS, len(hidden), places=_places(hidden)))
    return findings + (too_large or _count_findings(tally))
