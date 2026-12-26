from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.i18n.translator import Locale
from app.core.storage import FileStorage
from app.modules.auth.public import CurrentUser
from app.modules.reports import service
from app.modules.reports.letter import decision_letter
from app.modules.reports.meeting_files import (
    WORD_MIME,
    FileRequest,
    MadeFile,
    MeetingFile,
    meeting_extract,
    meeting_file,
)
from app.modules.reports.models import ReportKind, ReportStatus
from app.modules.reports.overview_export import export_overview
from app.modules.reports.sheets import MIME_TYPE

router = APIRouter(tags=["reports"])

DbSession = Annotated[Session, Depends(get_session)]
AppSettings = Annotated[Settings, Depends(get_app_settings)]


def _file_request(settings: AppSettings, locale: Annotated[Locale, Query()] = "ru") -> FileRequest:
    return FileRequest(settings.templates_dir, locale)


FileOptions = Annotated[FileRequest, Depends(_file_request)]


class ReportRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    application_id: UUID
    kind: ReportKind
    status: ReportStatus
    locale: str
    filename: str | None
    size_bytes: int | None
    job_id: UUID | None
    created_at: datetime
    updated_at: datetime


class ReportList(BaseModel):
    items: list[ReportRead]


class ReportCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: ReportKind
    locale: Literal["ru", "ky", "en"] = "ru"


class ReportStarted(BaseModel):
    report_id: UUID
    job_id: UUID


@router.get("/applications/{application_id}/reports")
def list_reports(application_id: UUID, user: CurrentUser, session: DbSession) -> ReportList:
    reports = service.list_reports(session, user, application_id)
    return ReportList(items=[ReportRead.model_validate(report) for report in reports])


@router.post("/applications/{application_id}/reports", status_code=status.HTTP_202_ACCEPTED)
def create_report(
    application_id: UUID, body: ReportCreate, user: CurrentUser, session: DbSession
) -> ReportStarted:
    report, job = service.request_report(session, user, application_id, body.kind, body.locale)
    return ReportStarted(report_id=report.id, job_id=job.id)


@router.get("/reports/{report_id}/download")
def download_report(
    report_id: UUID, user: CurrentUser, session: DbSession, settings: AppSettings
) -> FileResponse:
    found = service.download_report(session, FileStorage(settings.storage_dir), user, report_id)
    return FileResponse(
        found.path,
        media_type=found.mime_type,
        filename=found.filename,
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.get("/overview/export")
def download_overview(
    user: CurrentUser,
    session: DbSession,
    date_from: Annotated[date | None, Query()] = None,
    date_to: Annotated[date | None, Query()] = None,
    locale: Annotated[Locale, Query()] = "ru",
) -> Response:
    file = export_overview(session, user, locale, date_from, date_to)
    return Response(
        file.content,
        media_type=MIME_TYPE,
        headers={
            "Content-Disposition": f'attachment; filename="{file.filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


def _file(made: MadeFile, media_type: str) -> Response:
    return Response(
        made.content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{made.filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/meetings/{meeting_id}/files/{kind}")
def download_meeting_file(
    meeting_id: UUID,
    kind: MeetingFile,
    user: CurrentUser,
    session: DbSession,
    options: FileOptions,
) -> Response:
    return _file(meeting_file(session, user, meeting_id, kind, options), WORD_MIME)


@router.get("/meetings/{meeting_id}/extracts/{application_id}")
def download_extract(
    meeting_id: UUID,
    application_id: UUID,
    user: CurrentUser,
    session: DbSession,
    options: FileOptions,
) -> Response:
    target = (meeting_id, application_id)
    return _file(meeting_extract(session, user, target, options), WORD_MIME)


@router.get("/applications/{application_id}/decision-letter")
def download_decision_letter(
    application_id: UUID, user: CurrentUser, session: DbSession, options: FileOptions
) -> Response:
    return _file(decision_letter(session, user, application_id, options), WORD_MIME)
