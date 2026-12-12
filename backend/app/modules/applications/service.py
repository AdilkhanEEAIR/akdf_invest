from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError, ErrorDetail
from app.modules.applications.models import Application, ApplicationStatus
from app.modules.applications.repository import ApplicationRepository
from app.modules.applications.schemas import ApplicationUpdate
from app.modules.rules.public import (
    active_profile,
    is_active_region,
    is_active_sector,
)
from app.modules.users.public import UserRead, UserRole

BOARD_STATUSES = frozenset(
    {ApplicationStatus.COMMITTEE, ApplicationStatus.APPROVED, ApplicationStatus.REJECTED}
)


def _not_found() -> AppError:
    return AppError("resource.not_found", 404)


def _withdrawn_from_committee(session: Session, application: Application) -> bool:
    history = ApplicationRepository(session).history(application.id)
    return bool(history) and history[-1].from_status == ApplicationStatus.COMMITTEE


def can_view(session: Session, user: UserRead, application: Application) -> bool:
    status = ApplicationStatus(application.status)
    match user.role:
        case UserRole.APPLICANT:
            return application.organization_id == user.organization_id
        case UserRole.ANALYST:
            return status != ApplicationStatus.DRAFT
        case UserRole.BOARD:
            return status in BOARD_STATUSES or (
                status == ApplicationStatus.WITHDRAWN
                and _withdrawn_from_committee(session, application)
            )
        case _:
            return True


def get_accessible_application(
    session: Session, user: UserRead, application_id: UUID
) -> Application:
    application = ApplicationRepository(session).get(application_id)
    if application is None or not can_view(session, user, application):
        raise _not_found()
    return application


def list_applications(
    session: Session, user: UserRead, status: ApplicationStatus | None = None
) -> list[Application]:
    query = select(Application).order_by(Application.created_at.desc())
    if user.role == UserRole.APPLICANT:
        query = query.where(Application.organization_id == user.organization_id)
    elif user.role == UserRole.ANALYST:
        query = query.where(Application.status != ApplicationStatus.DRAFT)
    elif user.role == UserRole.BOARD:
        query = query.where(Application.status.in_(BOARD_STATUSES))
    if status is not None:
        query = query.where(Application.status == status)
    return list(session.scalars(query))


def create_draft(session: Session, user: UserRead) -> Application:
    if user.role != UserRole.APPLICANT or user.organization_id is None:
        raise AppError("auth.forbidden", 403)
    application = ApplicationRepository(session).add(
        Application(
            fund_profile_id=active_profile(session).id,
            organization_id=user.organization_id,
            created_by_id=user.id,
        )
    )
    session.commit()
    return application


def _own_draft(session: Session, user: UserRead, application_id: UUID) -> Application:
    application = get_accessible_application(session, user, application_id)
    if user.role != UserRole.APPLICANT:
        raise AppError("auth.forbidden", 403)
    if application.status != ApplicationStatus.DRAFT:
        raise AppError("application.not_editable", 409)
    return application


def _check_references(session: Session, values: dict[str, object]) -> None:
    checks = (("sector_id", is_active_sector), ("project_region_id", is_active_region))
    unknown = [
        ErrorDetail(field=name, code="not_found", message="unknown reference")
        for name, check in checks
        if isinstance(value := values.get(name), UUID) and not check(session, value)
    ]
    if unknown:
        raise AppError("validation.failed", 422, details=unknown)


def update_draft(
    session: Session, user: UserRead, application_id: UUID, changes: ApplicationUpdate
) -> Application:
    application = _own_draft(session, user, application_id)
    values = changes.model_dump(exclude_unset=True)
    _check_references(session, values)
    for name, value in values.items():
        setattr(application, name, value)
    application.version += 1
    session.commit()
    return application
