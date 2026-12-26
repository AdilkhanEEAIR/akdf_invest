from dataclasses import dataclass
from datetime import date
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError
from app.core.workdays import local_date
from app.modules.applications.public import application_record
from app.modules.audit.public import AuditActor
from app.modules.portfolio.models import PortfolioProject, ProjectStatus
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead, UserRole

STAFF = (UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN)


@dataclass(frozen=True)
class ProjectBrief:
    id: UUID
    application_id: UUID
    organization_id: UUID
    title: str
    analyst_id: UUID | None


def actor(user: UserRead) -> AuditActor:
    return AuditActor(role=user.role, user_id=user.id)


def today(session: Session) -> date:
    return local_date(clock.utc_now(), active_profile(session).config.utc_offset_hours)


def visible_project(session: Session, user: UserRead, project_id: UUID) -> PortfolioProject:
    project = session.get(PortfolioProject, project_id)
    own = (
        project is not None
        and user.role == UserRole.APPLICANT
        and user.organization_id == project.organization_id
    )
    if project is None or not (own or user.role in STAFF):
        raise AppError("resource.not_found", 404)
    return project


def staff_project(session: Session, user: UserRead, project_id: UUID) -> PortfolioProject:
    if user.role not in STAFF:
        raise AppError("auth.forbidden", 403)
    return visible_project(session, user, project_id)


def active_project(
    session: Session, user: UserRead, project_id: UUID, roles: tuple[UserRole, ...]
) -> PortfolioProject:
    if user.role not in roles:
        raise AppError("auth.forbidden", 403)
    project = visible_project(session, user, project_id)
    if project.status != ProjectStatus.ACTIVE:
        raise AppError("resource.conflict", 409)
    return project


def project_brief(session: Session, project_id: UUID) -> ProjectBrief:
    project = session.get_one(PortfolioProject, project_id)
    application = application_record(session, project.application_id)
    return ProjectBrief(
        id=project.id,
        application_id=project.application_id,
        organization_id=project.organization_id,
        title=project.title,
        analyst_id=application.assigned_analyst_id if application else None,
    )
