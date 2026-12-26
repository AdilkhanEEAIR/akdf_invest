from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.pagination import Pagination
from app.modules.auth.public import CurrentUser, require_roles
from app.modules.integrations import admin, company_checks
from app.modules.integrations.ports import ExternalSystem
from app.modules.users.public import UserRead, UserRole

router = APIRouter(tags=["integrations"])

DbSession = Annotated[Session, Depends(get_session)]
Admin = Annotated[UserRead, Depends(require_roles(UserRole.ADMIN))]


@router.get("/admin/integrations")
def list_systems(_: Admin, session: DbSession) -> admin.SystemList:
    return admin.list_systems(session)


@router.get("/admin/integrations/exchanges")
def list_exchanges(
    _: Admin, session: DbSession, pagination: Pagination, system: ExternalSystem | None = None
) -> admin.ExchangePage:
    return admin.list_exchanges(session, system, pagination)


@router.put("/admin/integrations/{system}")
def switch_system(
    system: ExternalSystem, data: admin.SystemSwitch, user: Admin, session: DbSession
) -> admin.SystemList:
    return admin.switch_system(session, user, system, data)


@router.post("/admin/integrations/{system}/check")
def check_system(system: ExternalSystem, user: Admin, session: DbSession) -> admin.SystemList:
    return admin.check_system(session, user, system)


@router.get("/applications/{application_id}/company-checks")
def list_company_checks(
    application_id: UUID, user: CurrentUser, session: DbSession
) -> company_checks.CompanyCheckList:
    return company_checks.list_checks(session, user, application_id)


@router.post("/applications/{application_id}/company-checks")
def request_company_check(
    application_id: UUID,
    data: company_checks.CompanyCheckRequest,
    user: CurrentUser,
    session: DbSession,
) -> company_checks.CompanyCheckList:
    return company_checks.request_check(session, user, application_id, data.system)
