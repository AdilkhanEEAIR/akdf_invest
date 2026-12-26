from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.i18n.translator import negotiate_locale
from app.core.rate_limit import API_KEY_RULE, rate_limited
from app.modules.admin import api_keys
from app.modules.applications.public import Overview, overview_data
from app.modules.auth.public import require_roles
from app.modules.users.public import UserRead, UserRole

router = APIRouter(tags=["api-keys"])

DbSession = Annotated[Session, Depends(get_session)]
Admin = Annotated[UserRead, Depends(require_roles(UserRole.ADMIN))]
BearerKey = Annotated[
    HTTPAuthorizationCredentials | None,
    Depends(HTTPBearer(auto_error=False, scheme_name="ApiKey")),
]
DateFilter = Annotated[date | None, Query()]


@router.get("/admin/api-keys")
def list_keys(_user: Admin, session: DbSession) -> api_keys.ApiKeyList:
    return api_keys.list_keys(session)


@router.post("/admin/api-keys", status_code=status.HTTP_201_CREATED)
def issue_key(data: api_keys.ApiKeyWrite, user: Admin, session: DbSession) -> api_keys.ApiKeyIssued:
    return api_keys.issue(session, user, data)


@router.post("/admin/api-keys/{key_id}/revoke")
def revoke_key(key_id: UUID, user: Admin, session: DbSession) -> api_keys.ApiKeyRead:
    return api_keys.revoke(session, user, key_id)


@router.get(
    "/external/overview",
    dependencies=[Depends(rate_limited(API_KEY_RULE))],
    response_model=Overview,
    response_model_exclude={"workload"},
)
def external_overview(
    request: Request,
    credentials: BearerKey,
    session: DbSession,
    date_from: DateFilter = None,
    date_to: DateFilter = None,
) -> Overview:
    api_keys.use(session, credentials.credentials if credentials else None)
    locale = negotiate_locale(request.headers.get("accept-language"))
    return overview_data(session, locale, date_from, date_to)
