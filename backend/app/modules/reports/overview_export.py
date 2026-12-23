import io
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date

from openpyxl import Workbook
from openpyxl.cell import Cell
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter
from sqlalchemy.orm import Session

from app.core import clock
from app.core.i18n.translator import Locale, translate
from app.core.workdays import local_date
from app.modules.applications.public import Overview, overview
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead

MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
HEADER_FILL = PatternFill("solid", fgColor="F6E6E8")
BOLD = Font(bold=True)
INTEGER = "#,##0"
DECIMAL = "#,##0.0"
FIRST_WIDTH = 40
OTHER_WIDTH = 22

Value = str | int | float | None


@dataclass(frozen=True)
class OverviewFile:
    filename: str
    content: bytes


class _Book:
    def __init__(self, data: Overview, locale: Locale, exported_on: date) -> None:
        self.workbook = Workbook()
        self.workbook.remove(self.workbook.worksheets[0])
        self.data = data
        self.locale = locale
        self.exported_on = exported_on

    def text(self, key: str) -> str:
        return translate(f"overview_export.{key}", self.locale)

    def sheet(self, key: str, columns: Sequence[str], rows: Sequence[Sequence[Value]]) -> None:
        sheet = self.workbook.create_sheet(self.text(f"sheets.{key}"))
        dates = {
            "date_from": self.data.date_from.strftime("%d.%m.%Y"),
            "date_to": self.data.date_to.strftime("%d.%m.%Y"),
            "exported_on": self.exported_on.strftime("%d.%m.%Y"),
        }
        _put(sheet.cell(row=1, column=1), self.text(f"sheets.{key}"), bold=True)
        _put(
            sheet.cell(row=2, column=1),
            translate("overview_export.period", self.locale, {**dates}),
        )
        for index, column in enumerate(columns, start=1):
            cell = sheet.cell(row=4, column=index)
            _put(cell, self.text(f"columns.{column}"), bold=True)
            cell.fill = HEADER_FILL
            sheet.column_dimensions[get_column_letter(index)].width = (
                FIRST_WIDTH if index == 1 else OTHER_WIDTH
            )
        for row_index, row in enumerate(rows, start=5):
            for column_index, value in enumerate(row, start=1):
                _put(sheet.cell(row=row_index, column=column_index), value)
        sheet.freeze_panes = "A5"


def _put(cell: Cell, value: Value, *, bold: bool = False) -> None:
    cell.value = value
    if isinstance(value, str):
        cell.data_type = "s"
    elif isinstance(value, float):
        cell.number_format = DECIMAL
    elif isinstance(value, int):
        cell.number_format = INTEGER
    if bold:
        cell.font = BOLD


def render_overview(data: Overview, locale: Locale, exported_on: date) -> bytes:
    book = _Book(data, locale, exported_on)
    decisions = data.decisions
    book.sheet(
        "totals",
        ["indicator", "value"],
        [
            [book.text("rows.submitted"), data.submitted],
            [book.text("rows.requested_amount"), data.requested_amount],
            [book.text("rows.approved_of_submitted"), data.approved_of_submitted],
            [book.text("rows.approved"), decisions.approved],
            [book.text("rows.rejected"), decisions.rejected],
            [book.text("rows.overdue"), sum(item.count for item in data.overdue)],
        ],
    )
    book.sheet(
        "funnel", ["stage", "applications"], [[item.title, item.count] for item in data.funnel]
    )
    book.sheet(
        "durations",
        ["stage", "average_days", "norm_days", "finished"],
        [[item.title, item.average_days, item.norm_days, item.finished] for item in data.durations],
    )
    book.sheet(
        "reasons",
        ["reason", "votes"],
        [[item.title, item.votes] for item in data.rejection_reasons],
    )
    unknown = book.text("unknown")
    for key, groups in (("regions", data.regions), ("sectors", data.sectors)):
        book.sheet(
            key,
            [key, "applications", "requested_amount"],
            [[item.title or unknown, item.count, item.requested_amount] for item in groups],
        )
    book.sheet(
        "overdue", ["stage", "applications"], [[item.title, item.count] for item in data.overdue]
    )
    book.sheet(
        "workload",
        ["analyst", "in_work", "overdue"],
        [
            [item.name or book.text("unassigned"), item.in_work, item.overdue]
            for item in data.workload
        ],
    )
    output = io.BytesIO()
    book.workbook.save(output)
    return output.getvalue()


def export_overview(
    session: Session,
    user: UserRead,
    locale: Locale,
    date_from: date | None,
    date_to: date | None,
) -> OverviewFile:
    data = overview(session, user, locale, date_from, date_to)
    offset = active_profile(session).config.utc_offset_hours
    content = render_overview(data, locale, local_date(clock.utc_now(), offset))
    first, last = data.date_from.isoformat(), data.date_to.isoformat()
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(
            "overview.exported",
            "overview",
            details={"date_from": first, "date_to": last, "locale": locale},
        ),
    )
    session.commit()
    return OverviewFile(filename=f"overview-{first}-{last}.xlsx", content=content)
