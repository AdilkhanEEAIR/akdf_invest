from dataclasses import dataclass
from enum import StrEnum
from pathlib import Path
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.i18n.translator import Locale
from app.core.workdays import fund_zone
from app.modules.applications.public import (
    ApplicationStatus,
    MeetingItemRead,
    MeetingRead,
    MeetingStatus,
    RoundResult,
    VoteCount,
    closed_round_record,
    decision_record,
    get_meeting,
)
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.reports.labels import LabelSet, load_labels
from app.modules.reports.render import Context
from app.modules.reports.word import render_word
from app.modules.rules.public import ProfileInfo, active_profile, profile_info
from app.modules.users.public import UserRead

WORD_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
DASH = "—"


class MeetingFile(StrEnum):
    AGENDA = "agenda"
    PROTOCOL = "protocol"


TEMPLATES = {MeetingFile.AGENDA: "agenda.docx", MeetingFile.PROTOCOL: "meeting_protocol.docx"}


@dataclass(frozen=True)
class MadeFile:
    filename: str
    content: bytes


@dataclass(frozen=True)
class FileRequest:
    templates_dir: Path
    locale: Locale

    def folder(self, code: str) -> Path:
        own = self.templates_dir / code
        return own if own.exists() else self.templates_dir / "default"


def _votes(count: VoteCount | None, labels: LabelSet) -> str:
    if count is None:
        return DASH
    return ", ".join(
        f"{labels.text('protocol', key).lower()}: {value}"
        for key, value in count.model_dump().items()
    )


def _outcome(item: MeetingItemRead, labels: LabelSet) -> str:
    if item.result:
        return labels.text("voting_result", item.result.value)
    return labels.text("status", item.status.value).capitalize()


def _name(item: MeetingItemRead) -> str:
    return " · ".join(part for part in (item.number, item.title) if part)


def _dissents(session: Session, meeting: MeetingRead, locale: Locale) -> list[object]:
    rows: list[object] = []
    for item in meeting.items:
        if item.round_position is None:
            continue
        closed = closed_round_record(session, item.application_id, locale, item.round_position)
        rows += [
            {"application": _name(item), "name": vote.full_name, "text": vote.dissent}
            for vote in (closed.votes if closed else [])
            if vote.dissent
        ]
    return rows or [{"application": DASH, "name": DASH, "text": DASH}]


def fund_info(session: Session) -> ProfileInfo:
    profile = profile_info(session, active_profile(session).id)
    if profile is None:
        raise AppError("resource.not_found", 404)
    return profile


def _context(session: Session, user: UserRead, meeting: MeetingRead, labels: LabelSet) -> Context:
    zone = fund_zone(active_profile(session).config.utc_offset_hours)
    return {
        "label": labels.values,
        "meeting": {
            "number": meeting.number,
            "held_at": meeting.held_at.astimezone(zone),
            "place": meeting.place,
            "items": [
                {
                    "position": position,
                    "application": _name(item),
                    "company": item.organization_name,
                    "amount": item.requested_amount,
                    "speaker": item.speaker_name or DASH,
                    "outcome": _outcome(item, labels),
                    "votes": _votes(item.votes, labels),
                }
                for position, item in enumerate(meeting.items, start=1)
            ],
        },
        "meta": {
            "fund_name": fund_info(session).name,
            "generated_at": clock.utc_now().astimezone(zone).replace(microsecond=0),
            "generated_by": user.full_name,
            "disclaimer": labels.text("disclaimer"),
        },
    }


def _held(meeting: MeetingRead) -> None:
    if meeting.status != MeetingStatus.HELD:
        raise AppError("meeting.not_held", 409)


def _log(session: Session, user: UserRead, meeting: MeetingRead, details: dict[str, str]) -> None:
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent("meeting.file_downloaded", "meeting", meeting.id, {**details}),
    )
    session.commit()


def meeting_file(
    session: Session, user: UserRead, meeting_id: UUID, kind: MeetingFile, request: FileRequest
) -> MadeFile:
    meeting = get_meeting(session, user, meeting_id)
    if kind == MeetingFile.PROTOCOL:
        _held(meeting)
    folder = request.folder(fund_info(session).code)
    labels = load_labels(folder, request.locale)
    context = _context(session, user, meeting, labels)
    if kind == MeetingFile.PROTOCOL and isinstance(context["meeting"], dict):
        context["meeting"]["dissents"] = _dissents(session, meeting, request.locale)
    content = render_word(folder / TEMPLATES[kind], context, request.locale, labels.missing)
    _log(session, user, meeting, {"file": kind.value, "locale": request.locale})
    return MadeFile(f"meeting-{meeting.number}-{kind}.docx", content)


def meeting_extract(
    session: Session,
    user: UserRead,
    target: tuple[UUID, UUID],
    request: FileRequest,
) -> MadeFile:
    meeting_id, application_id = target
    meeting = get_meeting(session, user, meeting_id)
    _held(meeting)
    item = next((row for row in meeting.items if row.application_id == application_id), None)
    if item is None:
        raise AppError("resource.not_found", 404)
    folder = request.folder(fund_info(session).code)
    labels = load_labels(folder, request.locale)
    alone = meeting.model_copy(update={"items": [item]})
    approved = item.result == RoundResult.APPROVED or (
        item.round_position is None and item.status == ApplicationStatus.APPROVED
    )
    decision = decision_record(session, application_id) if approved else None
    context = _context(session, user, alone, labels) | {
        "item": {
            "number": item.number,
            "title": item.title,
            "company": item.organization_name,
            "outcome": _outcome(item, labels),
            "approved_amount": decision.approved_amount if decision else None,
            "approved_share": decision.approved_share_percent if decision else None,
            "conditions": (decision.conditions if decision else None) or DASH,
            "votes": _votes(item.votes, labels),
        }
    }
    content = render_word(folder / "meeting_extract.docx", context, request.locale, labels.missing)
    _log(
        session,
        user,
        meeting,
        {"file": "extract", "locale": request.locale, "application_id": str(application_id)},
    )
    return MadeFile(f"meeting-{meeting.number}-{item.number}-extract.docx", content)
