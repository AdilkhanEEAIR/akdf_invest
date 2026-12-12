from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.pagination import Page, Pagination
from app.modules.ai import public as ai
from app.modules.auth.public import require_roles
from app.modules.users.public import UserRead, UserRole

router = APIRouter(prefix="/admin", tags=["admin"])

Admin = Annotated[UserRead, Depends(require_roles(UserRole.ADMIN))]
DbSession = Annotated[Session, Depends(get_session)]
AppSettings = Annotated[Settings, Depends(get_app_settings)]


@router.get("/ai/providers")
def ai_providers(_: Admin, session: DbSession, settings: AppSettings) -> ai.ProvidersOverview:
    return ai.provider_overview(session, settings)


@router.get("/ai/calls")
def ai_calls(
    _: Admin,
    session: DbSession,
    pagination: Pagination,
    filters: Annotated[ai.CallFilters, Query()],
) -> Page[ai.LLMCallRead]:
    items, total = ai.list_calls(session, filters, pagination)
    return Page(items=items, page=pagination.page, page_size=pagination.page_size, total=total)
