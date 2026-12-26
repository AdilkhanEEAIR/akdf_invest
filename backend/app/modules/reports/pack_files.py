import io
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import date

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.presentation import Presentation as PptxPresentation
from pptx.slide import Slide
from pptx.util import Emu, Inches, Pt

from app.core.i18n.translator import Locale, translate
from app.modules.applications.public import ManagementReports, OverdueApplication, Overview
from app.modules.portfolio.public import PortfolioSummary
from app.modules.reports.sheets import SheetBook, Value

PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
SLIDE_WIDTH = Inches(13.333)
SLIDE_HEIGHT = Inches(7.5)
MARGIN = Inches(0.6)
CONTENT_WIDTH = Emu(SLIDE_WIDTH - 2 * MARGIN)
ROW_HEIGHT = Inches(0.42)
MAX_ROWS = 10
_color: Callable[[str], RGBColor] = RGBColor.from_string
BRAND = _color("8A1538")
BRAND_SOFT = _color("F6E6E8")
INK = _color("2B2325")
WHITE = _color("FFFFFF")
DASH = "—"
FEW_STAGES = 5


@dataclass(frozen=True)
class MonthTotals:
    overview: Overview
    reports: ManagementReports

    def share(self) -> int | None:
        finished = sum(stage.finished for stage in self.reports.stages)
        kept = sum(stage.on_time for stage in self.reports.stages)
        return round(kept / finished * 100) if finished else None


@dataclass(frozen=True)
class PackData:
    month: date
    made_on: date
    locale: Locale
    current: MonthTotals
    previous: MonthTotals
    overdue: list[OverdueApplication]
    portfolio: PortfolioSummary

    def text(self, key: str) -> str:
        return translate(f"management_pack.{key}", self.locale)

    def month_name(self) -> str:
        return f"{self.text(f'months.{self.month.month}')} {self.month.year}"

    def note(self) -> str:
        return translate(
            "management_pack.note",
            self.locale,
            {"month": self.month_name(), "made_on": self.made_on.strftime("%d.%m.%Y")},
        )


@dataclass(frozen=True)
class Table:
    key: str
    columns: list[str]
    rows: list[list[Value]]


def _percent(value: int | None) -> str:
    return DASH if value is None else f"{value} %"


def _totals(month: MonthTotals) -> list[Value]:
    overview = month.overview
    return [
        overview.submitted,
        overview.requested_amount,
        overview.decisions.approved,
        overview.decisions.rejected,
        _percent(month.share()),
    ]


def _kept(on_time: int, finished: int) -> str:
    return _percent(round(on_time / finished * 100) if finished else None)


def pack_tables(data: PackData) -> list[Table]:
    reports = data.current.reports
    names = ("submitted", "requested", "approved", "rejected", "on_time")
    unknown = data.text("unknown")
    portfolio = data.portfolio
    return [
        Table(
            "totals",
            ["indicator", "month", "previous"],
            [
                [data.text(f"rows.{name}"), now, before]
                for name, now, before in zip(
                    names, _totals(data.current), _totals(data.previous), strict=True
                )
            ],
        ),
        Table(
            "regions",
            ["region", "submitted", "requested", "approved", "approved_amount", "jobs"],
            [
                [
                    row.title or unknown,
                    row.submitted,
                    row.requested_amount,
                    row.approved,
                    row.approved_amount,
                    row.jobs,
                ]
                for row in reports.regions
            ],
        ),
        Table(
            "stages",
            ["stage", "finished", "on_time", "share"],
            [
                [row.title, row.finished, row.on_time, _kept(row.on_time, row.finished)]
                for row in reports.stages
            ],
        ),
        Table(
            "analysts",
            ["analyst", "applications", "finished", "on_time", "share", "remark"],
            [
                [
                    row.name or data.text("unassigned"),
                    row.applications,
                    row.finished,
                    row.on_time,
                    _kept(row.on_time, row.finished),
                    data.text("few") if row.finished < FEW_STAGES else "",
                ]
                for row in reports.analysts
            ],
        ),
        Table(
            "overdue",
            ["application", "stage", "due_on", "late_days", "analyst"],
            [
                [
                    " · ".join(part for part in (row.number, row.title) if part) or DASH,
                    row.stage,
                    row.due_on.strftime("%d.%m.%Y"),
                    row.days,
                    row.analyst or data.text("unassigned"),
                ]
                for row in data.overdue
            ],
        ),
        Table(
            "portfolio",
            ["indicator", "value"],
            [
                [data.text("rows.projects"), portfolio.projects_total],
                [data.text("rows.active"), portfolio.active],
                [data.text("rows.invested"), portfolio.invested_amount],
                [data.text("rows.jobs_planned"), portfolio.planned_jobs],
                [data.text("rows.jobs_fact"), portfolio.fact_jobs],
                [data.text("rows.signals"), len(portfolio.with_signals)],
            ],
        ),
    ]


def render_pack_book(data: PackData) -> bytes:
    book = SheetBook(data.note())
    for table in pack_tables(data):
        columns = [data.text(f"columns.{column}") for column in table.columns]
        book.sheet(data.text(f"sheets.{table.key}"), columns, table.rows)
    return book.content()


def _write(slide: Slide, box: tuple[int, int], text: str, size: int, color: RGBColor = INK) -> None:
    top, height = box
    shape = slide.shapes.add_textbox(MARGIN, Emu(top), CONTENT_WIDTH, Emu(height))
    shape.text_frame.word_wrap = True
    run = shape.text_frame.paragraphs[0].add_run()
    run.text = text
    run.font.size = Pt(size)
    run.font.color.rgb = color


def _shown(value: Value) -> str:
    if value is None:
        return DASH
    if isinstance(value, int):
        return f"{value:,}".replace(",", " ")
    return str(value)


def _grid(slide: Slide, columns: Sequence[str], rows: Sequence[Sequence[Value]]) -> None:
    height = Emu(ROW_HEIGHT * (len(rows) + 1))
    shape = slide.shapes.add_table(
        len(rows) + 1, len(columns), MARGIN, Inches(1.6), CONTENT_WIDTH, height
    )
    table = shape.table
    first = Emu(CONTENT_WIDTH * 2 // (len(columns) + 1))
    other = Emu((CONTENT_WIDTH - first) // max(len(columns) - 1, 1))
    for index in range(len(columns)):
        table.columns[index].width = first if index == 0 else other
    for row_index, row in enumerate([columns, *rows]):
        for column_index, value in enumerate(row):
            cell = table.cell(row_index, column_index)
            solid: Callable[[], None] = cell.fill.solid
            solid()
            cell.fill.fore_color.rgb = BRAND_SOFT if row_index == 0 else WHITE
            run = cell.text_frame.paragraphs[0].add_run()
            run.text = _shown(value)
            run.font.size = Pt(13)
            run.font.bold = row_index == 0
            run.font.color.rgb = INK


def _slide(presentation: PptxPresentation, title: str, note: str) -> Slide:
    slide: Slide = presentation.slides.add_slide(presentation.slide_layouts[6])
    _write(slide, (Inches(0.5), Inches(0.8)), title, 28, BRAND)
    _write(slide, (Inches(6.9), Inches(0.4)), note, 10)
    return slide


def render_pack_slides(data: PackData) -> bytes:
    presentation = Presentation()
    presentation.slide_width = SLIDE_WIDTH
    presentation.slide_height = SLIDE_HEIGHT
    cover = _slide(presentation, data.text("title"), data.note())
    _write(cover, (Inches(2.6), Inches(1.2)), data.month_name(), 44)
    for table in pack_tables(data):
        slide = _slide(presentation, data.text(f"sheets.{table.key}"), data.note())
        if not table.rows:
            _write(slide, (Inches(1.8), Inches(0.6)), data.text("empty"), 18)
            continue
        columns = [data.text(f"columns.{column}") for column in table.columns]
        _grid(slide, columns, table.rows[:MAX_ROWS])
        hidden = len(table.rows) - MAX_ROWS
        if hidden > 0:
            more = translate("management_pack.more", data.locale, {"count": str(hidden)})
            _write(slide, (Inches(6.4), Inches(0.4)), more, 13)
    output = io.BytesIO()
    presentation.save(output)
    return output.getvalue()
