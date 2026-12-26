from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core import events
from app.core.errors import AppError
from app.modules.applications.models import Application, ApplicationSource
from app.modules.applications.repository import ApplicationRepository
from app.modules.applications.service import (
    audit_actor,
    editable_draft,
    get_accessible_application,
)
from app.modules.audit.public import AuditEvent, record
from app.modules.organizations.public import (
    Account,
    Founder,
    Manager,
    OrganizationCreate,
    OrganizationRead,
    OrganizationUpdate,
    create_organization,
    get_organization,
    organization_by_inn,
    update_organization,
)
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead, UserRole, organization_has_users


class WalkInCompany(OrganizationCreate):
    founders: list[Founder] = Field(default=[], max_length=20)
    managers: list[Manager] = Field(default=[], max_length=20)
    accounts: list[Account] = Field(default=[], max_length=10)


class WalkInCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    organization: WalkInCompany


OWNERSHIP = {"founders", "managers", "accounts"}


def _new_company(session: Session, user: UserRead, data: WalkInCompany) -> UUID:
    known = organization_by_inn(session, data.inn)
    if known is not None:
        if organization_has_users(session, known.id):
            raise AppError("application.company_has_account", 409)
        return known.id
    created = create_organization(
        session, OrganizationCreate.model_validate(data.model_dump(exclude=OWNERSHIP))
    )
    lists = {name: value for name, value in data.model_dump(include=OWNERSHIP).items() if value}
    update_organization(session, created.id, OrganizationUpdate.model_validate(lists))
    record(
        session,
        audit_actor(user),
        AuditEvent("organization.entered", "organization", created.id, {"inn": data.inn}),
    )
    return created.id


def create_walk_in(session: Session, user: UserRead, data: WalkInCreate) -> Application:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    application = ApplicationRepository(session).add(
        Application(
            fund_profile_id=active_profile(session).id,
            organization_id=_new_company(session, user, data.organization),
            created_by_id=user.id,
            source=ApplicationSource.WALK_IN,
        )
    )
    record(
        session,
        audit_actor(user),
        AuditEvent(
            "application.created",
            "application",
            application.id,
            {"source": ApplicationSource.WALK_IN},
        ),
    )
    events.publish(session, events.ApplicationCreated(application.id, walk_in=True))
    session.commit()
    return application


def _company_of(session: Session, application: Application) -> OrganizationRead:
    organization = get_organization(session, application.organization_id)
    if organization is None:
        raise AppError("resource.not_found", 404)
    return organization


def read_company(session: Session, user: UserRead, application_id: UUID) -> OrganizationRead:
    return _company_of(session, editable_draft(session, user, application_id))


def change_company(
    session: Session, user: UserRead, application_id: UUID, changes: OrganizationUpdate
) -> OrganizationRead:
    application = editable_draft(session, user, application_id)
    if user.role != UserRole.APPLICANT and organization_has_users(
        session, application.organization_id
    ):
        raise AppError("application.company_has_account", 409)
    updated = update_organization(session, application.organization_id, changes)
    record(
        session,
        audit_actor(user),
        AuditEvent("organization.updated", "organization", application.organization_id),
    )
    session.commit()
    return updated


def company_to_invite(session: Session, user: UserRead, application_id: UUID) -> UUID:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    application = get_accessible_application(session, user, application_id)
    if organization_has_users(session, application.organization_id):
        raise AppError("application.company_has_account", 409)
    return application.organization_id
