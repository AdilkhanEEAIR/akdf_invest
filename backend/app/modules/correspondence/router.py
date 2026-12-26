from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.pagination import Pagination
from app.core.storage import FileStorage
from app.modules.auth.public import CurrentUser
from app.modules.correspondence import approvals, execution, reading, register, replies, resolutions
from app.modules.correspondence.models import LetterDirection, LetterStatus
from app.modules.correspondence.reading import LetterPage, LetterRead
from app.modules.documents.public import read_limited
from app.modules.reports.public import WORD_MIME

router = APIRouter(prefix="/letters", tags=["correspondence"])

DbSession = Annotated[Session, Depends(get_session)]


AppSettings = Annotated[Settings, Depends(get_app_settings)]


def _storage(settings: AppSettings) -> FileStorage:
    return FileStorage(settings.storage_dir)


async def _upload(file: Annotated[UploadFile, File()]) -> register.UploadedFile:
    return register.UploadedFile(file.filename, await read_limited(file))


def _filters(
    *,
    direction: LetterDirection | None = None,
    letter_status: Annotated[LetterStatus | None, Query(alias="status")] = None,
    q: Annotated[str, Query(max_length=100)] = "",
    waiting: bool = False,
    overdue: bool = False,
) -> reading.LetterFilters:
    return reading.LetterFilters(
        direction=direction, status=letter_status, q=q, waiting=waiting, overdue=overdue
    )


Storage = Annotated[FileStorage, Depends(_storage)]


@router.get("")
def list_letters(
    user: CurrentUser,
    session: DbSession,
    pagination: Pagination,
    filters: Annotated[reading.LetterFilters, Depends(_filters)],
) -> LetterPage:
    return reading.list_letters(session, user, filters, pagination)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_letter(data: register.LetterCreate, user: CurrentUser, session: DbSession) -> LetterRead:
    return register.create_letter(session, user, data)


@router.get("/execution")
def read_execution(
    user: CurrentUser,
    session: DbSession,
    date_from: date | None = None,
    date_to: date | None = None,
) -> execution.ExecutionReport:
    return execution.execution_report(session, user, date_from, date_to)


@router.get("/{letter_id}")
def read_letter(letter_id: UUID, user: CurrentUser, session: DbSession) -> LetterRead:
    return reading.read_letter(session, user, reading.visible_letter(session, user, letter_id))


@router.patch("/{letter_id}")
def update_letter(
    letter_id: UUID, data: register.LetterUpdate, user: CurrentUser, session: DbSession
) -> LetterRead:
    return register.update_letter(session, user, letter_id, data)


@router.post("/{letter_id}/file")
def attach_file(
    letter_id: UUID,
    upload: Annotated[register.UploadedFile, Depends(_upload)],
    user: CurrentUser,
    session: DbSession,
    storage: Storage,
) -> LetterRead:
    return register.attach_file(session, user, letter_id, storage, upload)


@router.get("/{letter_id}/file")
def download_file(
    letter_id: UUID, user: CurrentUser, session: DbSession, storage: Storage
) -> FileResponse:
    found = register.letter_file(session, user, letter_id, storage)
    return FileResponse(
        found.path,
        media_type=found.mime,
        filename=found.name,
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.post("/{letter_id}/file-away")
def file_away(
    letter_id: UUID, data: register.LetterFileAway, user: CurrentUser, session: DbSession
) -> LetterRead:
    return register.file_away(session, user, letter_id, data)


@router.post("/{letter_id}/resolutions")
def add_resolution(
    letter_id: UUID, data: resolutions.ResolutionCreate, user: CurrentUser, session: DbSession
) -> LetterRead:
    return register.resolve(session, user, letter_id, data)


@router.post("/{letter_id}/send")
def send_letter(
    letter_id: UUID, data: approvals.LetterSend, user: CurrentUser, session: DbSession
) -> LetterRead:
    return approvals.send_letter(session, user, letter_id, data)


@router.post("/{letter_id}/decide")
def decide_letter(
    letter_id: UUID, data: approvals.LetterDecide, user: CurrentUser, session: DbSession
) -> LetterRead:
    return approvals.decide_letter(session, user, letter_id, data)


@router.post("/{letter_id}/mark-sent")
def mark_sent(letter_id: UUID, user: CurrentUser, session: DbSession) -> LetterRead:
    return approvals.mark_sent(session, user, letter_id)


@router.post("/{letter_id}/cancel")
def cancel_letter(letter_id: UUID, user: CurrentUser, session: DbSession) -> LetterRead:
    return approvals.cancel_letter(session, user, letter_id)


@router.post("/{letter_id}/reply", status_code=status.HTTP_201_CREATED)
def reply_to_letter(
    letter_id: UUID, data: replies.ReplyCreate, user: CurrentUser, session: DbSession
) -> LetterRead:
    return replies.reply_to_letter(session, user, letter_id, data)


@router.get("/{letter_id}/word")
def letter_word(
    letter_id: UUID, user: CurrentUser, session: DbSession, settings: AppSettings
) -> Response:
    return Response(
        replies.letter_word(session, user, letter_id, settings),
        media_type=WORD_MIME,
        headers={"Content-Disposition": 'attachment; filename="letter.docx"'},
    )
