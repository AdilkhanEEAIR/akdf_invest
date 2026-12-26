from dataclasses import asdict, dataclass
from datetime import date
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError, ErrorDetail
from app.modules.audit.public import AuditEvent, record
from app.modules.portfolio.access import active_project, actor, staff_project, today
from app.modules.portfolio.files import FileRead, ProjectContext, Upload, save_file
from app.modules.portfolio.models import ProjectFile, SiteVisit, VisitPhoto
from app.modules.portfolio.photos import clean_photo
from app.modules.users.public import UserRead, UserRole, full_names

MAX_PHOTOS = 10
MAX_PHOTO_BYTES = 5 * 1024 * 1024


@dataclass(frozen=True)
class VisitWrite:
    visited_on: date
    participants: str
    findings: str


class VisitRead(BaseModel):
    id: UUID
    project_id: UUID
    visited_on: date
    participants: str
    findings: str
    created_by: str | None
    photos: list[FileRead]


class VisitList(BaseModel):
    items: list[VisitRead]


def _photos(session: Session, visit_id: UUID) -> list[FileRead]:
    query = (
        select(ProjectFile)
        .join(VisitPhoto, VisitPhoto.file_id == ProjectFile.id)
        .where(VisitPhoto.visit_id == visit_id)
        .order_by(VisitPhoto.position)
    )
    return [FileRead.model_validate(file) for file in session.scalars(query)]


def _read(session: Session, visits: list[SiteVisit]) -> list[VisitRead]:
    names = full_names(session, {visit.created_by_id for visit in visits})
    return [
        VisitRead(
            id=visit.id,
            project_id=visit.project_id,
            visited_on=visit.visited_on,
            participants=visit.participants,
            findings=visit.findings,
            created_by=names.get(visit.created_by_id),
            photos=_photos(session, visit.id),
        )
        for visit in visits
    ]


def list_visits(session: Session, user: UserRead, project_id: UUID) -> VisitList:
    project = staff_project(session, user, project_id)
    query = (
        select(SiteVisit)
        .where(SiteVisit.project_id == project.id)
        .order_by(SiteVisit.visited_on.desc(), SiteVisit.created_at.desc())
    )
    return VisitList(items=_read(session, list(session.scalars(query))))


def _prepared(photos: list[Upload]) -> list[Upload]:
    if any(len(photo.content) > MAX_PHOTO_BYTES for photo in photos):
        raise AppError("document.too_large", 413)
    ready = []
    for position, photo in enumerate(photos, start=1):
        content, extension = clean_photo(photo.content)
        ready.append(Upload(f"photo-{position}{extension}", content))
    return ready


def create_visit(
    context: ProjectContext, project_id: UUID, data: VisitWrite, photos: list[Upload]
) -> VisitRead:
    session, user = context.session, context.user
    project = active_project(session, user, project_id, (UserRole.ANALYST,))
    if data.visited_on > today(session):
        detail = ErrorDetail(field="visited_on", code="out_of_range", message="out of range")
        raise AppError("validation.failed", 422, details=[detail])
    ready = _prepared(photos)
    visit = SiteVisit(project_id=project.id, created_by_id=user.id, **asdict(data))
    session.add(visit)
    session.flush()
    for position, photo in enumerate(ready, start=1):
        file = save_file(context, project, photo)
        session.add(VisitPhoto(visit_id=visit.id, file_id=file.id, position=position))
    details: dict[str, object] = {"project_id": str(project.id), "photos": len(ready)}
    record(session, actor(user), AuditEvent("site_visit.recorded", "site_visit", visit.id, details))
    session.commit()
    return _read(session, [visit])[0]
