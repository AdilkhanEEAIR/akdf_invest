from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.core.storage import FileStorage
from app.modules.applications.public import visible_facts
from app.modules.correspondence.approval_chain import restart_approval
from app.modules.correspondence.models import Letter, LetterDirection, LetterStatus
from app.modules.correspondence.numbering import next_number
from app.modules.correspondence.reading import (
    EDITABLE,
    REGISTRARS,
    LetterRead,
    log,
    read_letter,
    registrar_letter,
    today,
    visible_letter,
)
from app.modules.correspondence.resolutions import ResolutionCreate, add_resolution
from app.modules.documents.public import check_proof, clean_filename
from app.modules.users.public import NotificationType, UserRead, UserRole, notify, staff_ids

Line = Annotated[str, Field(min_length=2, max_length=300)]


class _Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class LetterCreate(_Input):
    direction: LetterDirection
    counterparty: Line
    subject: Line
    body: str | None = Field(default=None, max_length=20_000)
    their_number: str | None = Field(default=None, max_length=60)
    their_date: date | None = None
    application_id: UUID | None = None
    reply_to_id: UUID | None = None


class LetterUpdate(_Input):
    counterparty: Line | None = None
    subject: Line | None = None
    body: str | None = Field(default=None, max_length=20_000)
    their_number: str | None = Field(default=None, max_length=60)
    their_date: date | None = None
    application_id: UUID | None = None


class LetterFileAway(_Input):
    note: str = Field(min_length=3, max_length=1000)


@dataclass(frozen=True)
class UploadedFile:
    name: str | None
    content: bytes


@dataclass(frozen=True)
class LetterFile:
    path: Path
    name: str
    mime: str


def invalid(field: str, code: str = "invalid") -> AppError:
    detail = ErrorDetail(field=field, code=code, message=code)
    return AppError("validation.failed", 422, details=[detail])


def _check_links(
    session: Session, user: UserRead, application_id: UUID | None, their_date: date | None
) -> None:
    if application_id and visible_facts(session, user, application_id) is None:
        raise invalid("application_id")
    if their_date and their_date > today(session):
        raise invalid("their_date", "in_future")


def add_letter(session: Session, user: UserRead, data: LetterCreate) -> Letter:
    if user.role not in REGISTRARS:
        raise AppError("auth.forbidden", 403)
    _check_links(session, user, data.application_id, data.their_date)
    if data.reply_to_id and session.get(Letter, data.reply_to_id) is None:
        raise invalid("reply_to_id")
    incoming = data.direction == LetterDirection.INCOMING
    day = today(session)
    letter = Letter(
        **data.model_dump(),
        created_by_id=user.id,
        status=LetterStatus.REGISTERED if incoming else LetterStatus.DRAFT,
        number=next_number(session, data.direction, day) if incoming else None,
        registered_on=day if incoming else None,
    )
    session.add(letter)
    log(session, user, letter, "registered" if incoming else "drafted")
    if incoming:
        params = {"letter_id": str(letter.id), "title": letter.subject}
        board = staff_ids(session, UserRole.BOARD)
        notify(session, board, NotificationType.LETTER_REGISTERED, None, params)
    return letter


def create_letter(session: Session, user: UserRead, data: LetterCreate) -> LetterRead:
    letter = add_letter(session, user, data)
    session.commit()
    return read_letter(session, user, letter)


def _touched(session: Session, letter: Letter) -> None:
    if letter.direction == LetterDirection.OUTGOING:
        restart_approval(session, letter)


def update_letter(
    session: Session, user: UserRead, letter_id: UUID, data: LetterUpdate
) -> LetterRead:
    letter = registrar_letter(session, user, letter_id, EDITABLE)
    given = data.model_dump(exclude_unset=True)
    for field in ("counterparty", "subject"):
        if field in given and given[field] is None:
            raise invalid(field, "required")
    application_id = given.get("application_id")
    if application_id == letter.application_id:
        application_id = None
    _check_links(session, user, application_id, given.get("their_date"))
    changed = sorted(name for name, value in given.items() if getattr(letter, name) != value)
    if changed:
        for name in changed:
            setattr(letter, name, given[name])
        _touched(session, letter)
        log(session, user, letter, "updated", fields=changed)
        session.commit()
    return read_letter(session, user, letter)


def attach_file(
    session: Session, user: UserRead, letter_id: UUID, storage: FileStorage, file: UploadedFile
) -> LetterRead:
    letter = registrar_letter(session, user, letter_id, EDITABLE)
    name = clean_filename(file.name)
    letter.file_mime = check_proof(name, file.content)
    letter.file_key = storage.save(file.content)
    letter.file_name = name
    _touched(session, letter)
    log(session, user, letter, "file_added")
    session.commit()
    return read_letter(session, user, letter)


def letter_file(
    session: Session, user: UserRead, letter_id: UUID, storage: FileStorage
) -> LetterFile:
    letter = visible_letter(session, user, letter_id)
    if letter.file_key is None:
        raise AppError("resource.not_found", 404)
    return LetterFile(
        storage.path_for(letter.file_key),
        letter.file_name or "letter",
        letter.file_mime or "application/octet-stream",
    )


def file_away(
    session: Session, user: UserRead, letter_id: UUID, data: LetterFileAway
) -> LetterRead:
    letter = registrar_letter(session, user, letter_id, (LetterStatus.REGISTERED,))
    letter.status = LetterStatus.FILED
    letter.note = data.note
    letter.closed_at = clock.utc_now()
    log(session, user, letter, "filed")
    session.commit()
    return read_letter(session, user, letter)


def resolve(
    session: Session, user: UserRead, letter_id: UUID, data: ResolutionCreate
) -> LetterRead:
    letter = visible_letter(session, user, letter_id)
    add_resolution(session, user, letter, data)
    log(session, user, letter, "resolved", executors=len(data.executor_ids))
    session.commit()
    return read_letter(session, user, letter)
