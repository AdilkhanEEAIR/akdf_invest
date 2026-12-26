import io
import re
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from pypdf import PdfReader
from pypdf.errors import PyPdfError

from app.modules.documents.workbook import UnreadableWorkbookError, read_sheets

HEADER_DISTANCE = 3
FEWEST_CELLS = 3
MAX_PDF_PAGES = 300
SEGMENT = re.compile(r"\S+(?: \S+)*")
DAY_FIRST = re.compile(r"(\d{1,2})[./](\d{1,2})[./](\d{4})")
YEAR_FIRST = re.compile(r"(\d{4})-(\d{2})-(\d{2})")
TIME_TAIL = r"(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?"
AMOUNT = re.compile(r"[(+\-−]?\s*\d[\d\s.,'’]*\)?-?(?:\s*(?:USD|KGS|EUR|RUB|сом))?", re.IGNORECASE)
MARKS = re.compile(r"[^\d.,]")
CENTS = re.compile(r"[.,](\d{1,2})$")


@dataclass(frozen=True)
class TableCell:
    start: int
    end: int
    value: object


Row = list[TableCell]


@dataclass(frozen=True)
class OperationTable:
    titles: list[str]
    rows: list[list[object]]
    notes: list[list[object]]
    other_tables: int


def _date(year: str, month: str, day: str) -> date | None:
    try:
        return date(int(year), int(month), int(day))
    except ValueError:
        return None


def dates_in(text: str) -> list[date]:
    found = [_date(year, month, day) for day, month, year in DAY_FIRST.findall(text)]
    found += [_date(*parts) for parts in YEAR_FIRST.findall(text)]
    return [day for day in found if day is not None]


def without_dates(text: str) -> str:
    return YEAR_FIRST.sub(" ", DAY_FIRST.sub(" ", text))


def as_date(value: object) -> date | None:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if not isinstance(value, str):
        return None
    text = value.strip()
    for pattern in (DAY_FIRST, YEAR_FIRST):
        if re.fullmatch(pattern.pattern + TIME_TAIL, text):
            return next(iter(dates_in(text)), None)
    return None


def as_amount(value: object) -> Decimal | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int | float):
        return Decimal(str(value))
    if not isinstance(value, str) or as_date(value) is not None:
        return None
    text = value.strip()
    if not AMOUNT.fullmatch(text):
        return None
    digits = MARKS.sub("", text).rstrip(".,")
    cents = CENTS.search(digits)
    whole = re.sub(r"[.,]", "", digits[: cents.start()] if cents else digits)
    try:
        number = Decimal(f"{whole or 0}.{cents[1] if cents else 0}")
    except InvalidOperation:
        return None
    return -number if re.search(r"^[(\-−]|-\s*(?:[A-Zа-я]+)?$", text) else number


def _is_operation(row: Row) -> bool:
    return (
        len(row) >= FEWEST_CELLS
        and any(as_date(cell.value) for cell in row)
        and any(as_amount(cell.value) is not None for cell in row)
    )


def _is_header(row: Row) -> bool:
    texts = [cell for cell in row if isinstance(cell.value, str) and as_amount(cell.value) is None]
    return len(texts) >= FEWEST_CELLS and len(texts) == len(row)


def _header(rows: list[Row]) -> Row | None:
    first = next((number for number, row in enumerate(rows) if _is_operation(row)), None)
    if first is None:
        return None
    above = rows[max(first - HEADER_DISTANCE, 0) : first]
    return next((row for row in reversed(above) if _is_header(row)), None)


def _titles(header: Row) -> list[str]:
    return [" ".join(str(cell.value).split()) for cell in header]


def _nearest(cell: TableCell, header: Row) -> int:
    def distance(number: int) -> tuple[int, float]:
        title = header[number]
        gap = max(title.start - cell.end, cell.start - title.end, 0)
        return gap, abs((title.start + title.end) - (cell.start + cell.end)) / 2

    return min(range(len(header)), key=distance)


def _aligned(row: Row, header: Row) -> list[object]:
    values: list[object] = [None] * len(header)
    for cell in row:
        number = _nearest(cell, header)
        held = values[number]
        values[number] = cell.value if held is None else f"{held} {cell.value}"
    return values


def _workbook_blocks(content: bytes) -> Iterator[list[Row]]:
    for sheet in read_sheets(content):
        yield [
            [
                TableCell(cell.column, cell.column, cell.value)
                for cell in cells
                if cell.value is not None and cell.value != ""
            ]
            for cells in sheet.rows()
        ]


def _pdf_blocks(content: bytes) -> Iterator[list[Row]]:
    try:
        reader = PdfReader(io.BytesIO(content))
        if len(reader.pages) > MAX_PDF_PAGES:
            raise UnreadableWorkbookError(str(len(reader.pages)))
        for page in reader.pages:
            text = page.extract_text(extraction_mode="layout") or ""
            yield [
                [
                    TableCell(found.start(), found.end() - 1, found[0])
                    for found in SEGMENT.finditer(line)
                ]
                for line in text.splitlines()
                if line.strip()
            ]
    except PyPdfError as error:
        raise UnreadableWorkbookError(str(error)) from error


def _collect(blocks: list[tuple[list[Row], Row]], other_tables: int) -> OperationTable:
    rows: list[list[object]] = []
    notes: list[list[object]] = []
    titles = _titles(blocks[0][1])
    for block, header in blocks:
        for row in block:
            if _is_operation(row):
                rows.append(_aligned(row, header))
            elif _titles(row) != titles:
                notes.append([cell.value for cell in row])
    return OperationTable(titles, rows, notes, other_tables)


def read_operations(content: bytes, *, is_pdf: bool) -> OperationTable | None:
    if not is_pdf:
        found = [
            (rows, header)
            for rows in _workbook_blocks(content)
            if (header := _header(rows)) is not None
        ]
        return _collect(found[:1], len(found) - 1) if found else None
    pages: list[tuple[list[Row], Row]] = []
    skipped: list[Row] = []
    for rows in _pdf_blocks(content):
        header = _header(rows)
        if header is None and not pages:
            skipped.extend(rows)
            continue
        if header is None or (pages and _titles(header) != _titles(pages[0][1])):
            header = pages[-1][1]
        pages.append((rows, header))
    if not pages:
        return None
    return _collect([(skipped + pages[0][0], pages[0][1]), *pages[1:]], 0)
