from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from app.modules.reports.dossier import MIME_TYPE as ZIP_MIME_TYPE
from app.modules.reports.excel import render_excel
from app.modules.reports.models import ReportKind
from app.modules.reports.render import Context
from app.modules.reports.slides import render_slides
from app.modules.reports.word import render_word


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
    ReportKind.MEMORANDUM: Generator(
        "memorandum.docx",
        "docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        render_word,
    ),
    ReportKind.BOARD_PROTOCOL: Generator(
        "board_protocol.docx",
        "docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        render_word,
    ),
    ReportKind.PRESENTATION: Generator(
        "presentation.pptx",
        "pptx",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        render_slides,
    ),
}

MIME_TYPES = {kind: generator.mime_type for kind, generator in GENERATORS.items()} | {
    ReportKind.DOSSIER: ZIP_MIME_TYPE
}
