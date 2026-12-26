import hashlib
import io
import zipfile
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path, PurePosixPath

from sqlalchemy.orm import Session

from app.core import clock
from app.core.jobs.public import PermanentJobError
from app.core.storage import FileStorage
from app.core.workdays import fund_zone
from app.modules.applications.public import decision_record, history_records
from app.modules.documents.public import AcceptedFile, accepted_files
from app.modules.reports.context import ReportRequest, build_context, report_locale
from app.modules.reports.excel import render_excel
from app.modules.reports.labels import LabelSet
from app.modules.reports.render import Context
from app.modules.reports.word import render_word
from app.modules.rules.public import active_profile

INVENTORY = "00-inventory.docx"
MIME_TYPE = "application/zip"


@dataclass(frozen=True)
class DossierSource:
    session: Session
    storage: FileStorage
    templates: Path
    labels: LabelSet
    request: ReportRequest


@dataclass
class _Archive:
    files: list[tuple[str, bytes]] = field(default_factory=list)
    rows: list[object] = field(default_factory=list)

    def add(self, path: str, content: bytes, row: Context) -> None:
        self.files.append((path, content))
        self.rows.append(
            {
                "position": len(self.files),
                "path": path,
                "sha256": hashlib.sha256(content).hexdigest(),
                **row,
            }
        )


def _history(source: DossierSource, offset: int) -> Context:
    session, labels = source.session, source.labels
    decision = decision_record(session, source.request.application_id)
    entries: list[object] = [
        {
            "at": entry.created_at.astimezone(fund_zone(offset)).replace(tzinfo=None),
            "status": labels.text("status", entry.to_status.value),
            "actor": entry.actor_name or labels.text("dossier", "system"),
            "comment": entry.comment or "—",
        }
        for entry in history_records(session, source.request.application_id)
    ]
    return {
        "decision": {
            "outcome": labels.text("status", decision.outcome.value) if decision else None,
            "amount": decision.approved_amount if decision else None,
            "share_percent": decision.approved_share_percent if decision else None,
            "conditions": decision.conditions if decision else None,
            "rationale": decision.rationale if decision else None,
        },
        "history": entries,
    }


def _checked(storage: FileStorage, file: AcceptedFile) -> bytes:
    content = storage.read(file.storage_key)
    if hashlib.sha256(content).hexdigest() != file.sha256:
        raise PermanentJobError("dossier.document_changed")
    return content


def _local(value: datetime, offset: int) -> datetime:
    return value.astimezone(fund_zone(offset)).replace(tzinfo=None)


def build_dossier(source: DossierSource) -> bytes:
    session, labels, locale = source.session, source.labels, source.request.locale
    offset = active_profile(session).config.utc_offset_hours
    context = build_context(session, source.request, labels)
    context |= _history(source, offset)
    made_at = _local(clock.utc_now(), offset)
    archive = _Archive()

    def word(template: str) -> bytes:
        return render_word(source.templates / template, context, locale, labels.missing)

    def add_made(path: str, title: str, content: bytes) -> None:
        archive.add(
            path,
            content,
            {
                "name": labels.text("dossier", title),
                "original": "—",
                "version": "—",
                "date": made_at.date(),
            },
        )

    add_made(
        "01-application.xlsx",
        "application",
        render_excel(source.templates / "export.xlsx", context, locale, labels.missing),
    )
    add_made("02-memorandum.docx", "memorandum", word("memorandum.docx"))
    add_made("03-history.docx", "history", word("history.docx"))
    if context["voting"] is not None:
        add_made("04-board-protocol.docx", "protocol", word("board_protocol.docx"))

    accepted = accepted_files(session, source.request.application_id, report_locale(locale))
    for position, file in enumerate(accepted.files, start=1):
        extension = PurePosixPath(file.filename).suffix.lower()
        archive.add(
            f"documents/{position:02d}-{file.code}{extension}",
            _checked(source.storage, file),
            {
                "name": file.name,
                "original": file.filename,
                "version": file.version,
                "date": _local(file.uploaded_at, offset).date(),
            },
        )
    context |= {
        "files": archive.rows,
        "left_out": accepted.left_out or labels.text("dossier", "all"),
    }

    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as target:
        target.writestr(INVENTORY, word("inventory.docx"))
        for path, content in archive.files:
            target.writestr(path, content)
    return output.getvalue()
