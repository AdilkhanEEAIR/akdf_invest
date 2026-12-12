from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.errors import AppError
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.auth.deps import CurrentUser, require_roles
from app.modules.auth.router import set_session_cookies
from app.modules.auth.schemas import PasswordChange
from app.modules.auth.service import AuthService
from app.modules.organizations.public import (
    OrganizationRead,
    OrganizationUpdate,
    get_organization,
    update_organization,
)
from app.modules.users.public import ProfileUpdate, UserRead, UserRole, update_profile

router = APIRouter(tags=["account"])

DbSession = Annotated[Session, Depends(get_session)]
Applicant = Annotated[UserRead, Depends(require_roles(UserRole.APPLICANT))]


@router.patch("/users/me")
def update_me(changes: ProfileUpdate, user: CurrentUser, session: DbSession) -> UserRead:
    updated = update_profile(session, user.id, changes)
    session.commit()
    return updated


@router.post("/users/me/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    payload: PasswordChange,
    user: CurrentUser,
    request: Request,
    session: DbSession,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> Response:
    result = AuthService(session, settings).change_password(
        user.id, payload.current_password, payload.new_password, request.headers.get("user-agent")
    )
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    set_session_cookies(response, result, settings)
    return response


@router.get("/organizations/me")
def read_my_organization(user: Applicant, session: DbSession) -> OrganizationRead:
    organization = get_organization(session, user.organization_id) if user.organization_id else None
    if organization is None:
        raise AppError("resource.not_found", 404)
    return organization


@router.patch("/organizations/me")
def update_my_organization(
    changes: OrganizationUpdate, user: Applicant, session: DbSession
) -> OrganizationRead:
    if user.organization_id is None:
        raise AppError("resource.not_found", 404)
    updated = update_organization(session, user.organization_id, changes)
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(
            "organization.updated",
            "organization",
            updated.id,
            {"fields": sorted(changes.model_dump(exclude_unset=True))},
        ),
    )
    session.commit()
    return updated
