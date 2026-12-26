from pathlib import Path
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.workdays import fund_zone, local_date
from app.modules.applications.public import (
    DecisionOutcome,
    closed_round_record,
    decision_record,
    get_accessible_application,
)
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.reports.labels import LabelSet, load_labels
from app.modules.reports.meeting_files import DASH, FileRequest, MadeFile, fund_info
from app.modules.reports.render import Context
from app.modules.reports.template_builder import add_pairs, label, marker, new_document
from app.modules.reports.word import render_word
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead, UserRole

READERS = frozenset({UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN})
TEMPLATES = {
    DecisionOutcome.APPROVED: "letter_approved.docx",
    DecisionOutcome.REJECTED: "letter_rejected.docx",
}


def _build(path: Path, text: str, rows: tuple[tuple[str, str], ...]) -> None:
    document = new_document("letter.title")
    add_pairs(
        document,
        (
            ("letter.to", "letter.company"),
            ("letter.attention", "letter.director"),
            ("fields.number", "letter.number"),
            ("fields.title", "letter.project"),
            ("letter.date", "letter.date"),
        ),
    )
    document.add_paragraph()
    document.add_paragraph(label(text))
    add_pairs(document, rows)
    document.add_paragraph()
    document.add_paragraph(label("letter.next"))
    document.add_paragraph(label("letter.signature") + ": ____________________")
    document.add_paragraph(marker("meta.fund_name"))
    document.save(str(path))


def build_approval_letter(path: Path) -> None:
    _build(
        path,
        "letter.approved",
        (
            ("protocol.amount", "letter.amount"),
            ("protocol.share", "letter.share"),
            ("columns.conclusion_conditions", "letter.conditions"),
        ),
    )


def build_rejection_letter(path: Path) -> None:
    _build(path, "letter.rejected", (("protocol.reasons", "letter.reasons"),))


def _reasons(session: Session, application_id: UUID, request: FileRequest) -> str:
    closed = closed_round_record(session, application_id, request.locale)
    names = dict.fromkeys(vote.reason for vote in (closed.votes if closed else []) if vote.reason)
    return "; ".join(names) or DASH


def _meta(session: Session, labels: LabelSet) -> Context:
    offset = active_profile(session).config.utc_offset_hours
    return {
        "fund_name": labels.text("letter", "fund"),
        "generated_at": clock.utc_now().astimezone(fund_zone(offset)).replace(microsecond=0),
        "disclaimer": labels.text("disclaimer"),
    }


def decision_letter(
    session: Session, user: UserRead, application_id: UUID, request: FileRequest
) -> MadeFile:
    if user.role not in READERS:
        raise AppError("auth.forbidden", 403)
    application = get_accessible_application(session, user, application_id)
    decision = decision_record(session, application.id)
    if decision is None:
        raise AppError("report.not_ready", 409)
    folder = request.folder(fund_info(session).code)
    labels = load_labels(folder, request.locale)
    snapshot = application.company_snapshot or {}
    offset = active_profile(session).config.utc_offset_hours
    context: Context = {
        "label": labels.values,
        "letter": {
            "company": snapshot.get("legal_name"),
            "director": snapshot.get("director_full_name"),
            "number": application.number,
            "project": application.title,
            "date": local_date(decision.created_at, offset),
            "amount": decision.approved_amount,
            "share": decision.approved_share_percent,
            "conditions": decision.conditions or DASH,
            "reasons": _reasons(session, application.id, request),
        },
        "meta": _meta(session, labels),
    }
    content = render_word(
        folder / TEMPLATES[decision.outcome], context, request.locale, labels.missing
    )
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(
            "application.letter_downloaded",
            "application",
            application.id,
            {"locale": request.locale},
        ),
    )
    session.commit()
    return MadeFile(f"{application.number}-decision-letter.docx", content)
