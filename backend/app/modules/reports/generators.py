from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from app.modules.reports.excel import render_excel
from app.modules.reports.models import ReportKind
from app.modules.reports.render import Context


@dataclass(frozen=True)
class Generator:
    template: str
    extension: str
    mime_type: str
    render: Callable[[Path, Context, str, str], bytes]


GENERATORS: dict[ReportKind, Generator] = {
    ReportKind.EXCEL_EXPORT: Generator(
        "export.xlsx",
        "xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        render_excel,
    ),
}
