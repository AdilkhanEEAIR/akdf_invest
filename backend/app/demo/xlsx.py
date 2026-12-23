import io
import zipfile
from dataclasses import dataclass, field
from xml.sax.saxutils import escape, quoteattr

MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
OFFICE_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PACKAGE_NS = "http://schemas.openxmlformats.org/package/2006"
SHEET_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml"
HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
FIRST_COLUMN_WIDTH = 34
COLUMN_WIDTH = 13


@dataclass(frozen=True)
class Formula:
    text: str
    value: int | float | str


Cell = str | int | float | Formula | None


@dataclass(frozen=True)
class Sheet:
    name: str
    rows: list[list[Cell]]
    hidden: bool = False


@dataclass(frozen=True)
class ExternalBook:
    target: str
    sheet: str
    cells: dict[str, float] = field(default_factory=dict)


def column_name(index: int) -> str:
    name = ""
    index += 1
    while index:
        index, remainder = divmod(index - 1, 26)
        name = chr(65 + remainder) + name
    return name


def _cell(row: int, column: int, value: Cell) -> str:
    if value is None:
        return ""
    reference = f"{column_name(column)}{row}"
    if isinstance(value, Formula):
        kind = ' t="e"' if isinstance(value.value, str) else ""
        return f'<c r="{reference}"{kind}><f>{escape(value.text)}</f><v>{value.value}</v></c>'
    if isinstance(value, str):
        return f'<c r="{reference}" t="inlineStr"><is><t>{escape(value)}</t></is></c>'
    return f'<c r="{reference}"><v>{value}</v></c>'


def _sheet(sheet: Sheet) -> str:
    rows = "".join(
        f'<row r="{number}">'
        + "".join(_cell(number, column, value) for column, value in enumerate(row))
        + "</row>"
        for number, row in enumerate(sheet.rows, start=1)
    )
    return (
        f'{HEADER}<worksheet xmlns="{MAIN_NS}"><cols>'
        f'<col min="1" max="1" width="{FIRST_COLUMN_WIDTH}" customWidth="1"/>'
        f'<col min="2" max="16" width="{COLUMN_WIDTH}" customWidth="1"/>'
        f"</cols><sheetData>{rows}</sheetData></worksheet>"
    )


def _relationships(items: list[tuple[str, str, str]]) -> str:
    links = "".join(
        f'<Relationship Id="{identifier}" Type="{OFFICE_NS}/{kind}" Target={quoteattr(target)}'
        + (' TargetMode="External"/>' if kind == "externalLinkPath" else "/>")
        for identifier, kind, target in items
    )
    return f'{HEADER}<Relationships xmlns="{PACKAGE_NS}/relationships">{links}</Relationships>'


def _content_types(parts: list[tuple[str, str]]) -> str:
    overrides = "".join(
        f'<Override PartName="{name}" ContentType="{SHEET_TYPE}.{kind}+xml"/>'
        for name, kind in parts
    )
    return (
        f'{HEADER}<Types xmlns="{PACKAGE_NS}/content-types">'
        '<Default Extension="rels" '
        'ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        f'<Default Extension="xml" ContentType="application/xml"/>{overrides}</Types>'
    )


def _workbook(sheets: list[Sheet], external: ExternalBook | None) -> str:
    listed = "".join(
        f'<sheet name={quoteattr(sheet.name)} sheetId="{number}"'
        + (' state="hidden"' if sheet.hidden else "")
        + f' r:id="rId{number}"/>'
        for number, sheet in enumerate(sheets, start=1)
    )
    references = (
        f'<externalReferences><externalReference r:id="rId{len(sheets) + 1}"/></externalReferences>'
        if external
        else ""
    )
    return (
        f'{HEADER}<workbook xmlns="{MAIN_NS}" xmlns:r="{OFFICE_NS}">'
        f"<sheets>{listed}</sheets>{references}</workbook>"
    )


def _external_link(book: ExternalBook) -> str:
    rows: dict[str, list[str]] = {}
    for reference, value in book.cells.items():
        row = reference.lstrip("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
        rows.setdefault(row, []).append(f'<cell r="{reference}"><v>{value}</v></cell>')
    data = "".join(f'<row r="{row}">{"".join(cells)}</row>' for row, cells in rows.items())
    return (
        f'{HEADER}<externalLink xmlns="{MAIN_NS}">'
        f'<externalBook xmlns:r="{OFFICE_NS}" r:id="rId1">'
        f"<sheetNames><sheetName val={quoteattr(book.sheet)}/></sheetNames>"
        f'<sheetDataSet><sheetData sheetId="0">{data}</sheetData></sheetDataSet>'
        "</externalBook></externalLink>"
    )


def build_xlsx(sheets: list[Sheet], external: ExternalBook | None = None) -> bytes:
    numbers = range(1, len(sheets) + 1)
    types = [("/xl/workbook.xml", "sheet.main")]
    types += [(f"/xl/worksheets/sheet{number}.xml", "worksheet") for number in numbers]
    links = [(f"rId{number}", "worksheet", f"worksheets/sheet{number}.xml") for number in numbers]
    parts = {
        f"xl/worksheets/sheet{number}.xml": _sheet(sheet)
        for number, sheet in zip(numbers, sheets, strict=True)
    }
    if external:
        name = "externalLinks/externalLink1.xml"
        types.append((f"/xl/{name}", "externalLink"))
        links.append((f"rId{len(sheets) + 1}", "externalLink", name))
        parts[f"xl/{name}"] = _external_link(external)
        parts["xl/externalLinks/_rels/externalLink1.xml.rels"] = _relationships(
            [("rId1", "externalLinkPath", external.target)]
        )
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", _content_types(types))
        archive.writestr(
            "_rels/.rels", _relationships([("rId1", "officeDocument", "xl/workbook.xml")])
        )
        archive.writestr("xl/workbook.xml", _workbook(sheets, external))
        archive.writestr("xl/_rels/workbook.xml.rels", _relationships(links))
        for path, content in parts.items():
            archive.writestr(path, content)
    return buffer.getvalue()
