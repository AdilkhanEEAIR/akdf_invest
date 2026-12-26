from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.modules.auth.deps import CurrentUser
from app.modules.rules.public import active_profile
from app.modules.users.public import (
    SubstitutionCreate,
    SubstitutionList,
    SubstitutionRead,
    cancel_substitution,
    create_substitution,
    list_substitutions,
)

router = APIRouter(prefix="/users/me/substitutions", tags=["account"])

DbSession = Annotated[Session, Depends(get_session)]


@router.get("")
def my_substitutions(user: CurrentUser, session: DbSession) -> SubstitutionList:
    return list_substitutions(session, user.id)


@router.post("", status_code=status.HTTP_201_CREATED)
def set_my_substitute(
    data: SubstitutionCreate, user: CurrentUser, session: DbSession
) -> SubstitutionRead:
    offset = active_profile(session).config.utc_offset_hours
    return create_substitution(session, user, user.id, data, offset)


@router.post("/{substitution_id}/cancel")
def end_my_substitution(
    substitution_id: UUID, user: CurrentUser, session: DbSession
) -> SubstitutionRead:
    return cancel_substitution(session, user, user.id, substitution_id)
