from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.pagination import Pagination
from app.modules.auth.public import CurrentUser
from app.modules.users import notification_service
from app.modules.users.notification_service import NotificationPage

router = APIRouter(prefix="/notifications", tags=["notifications"])

DbSession = Annotated[Session, Depends(get_session)]


@router.get("")
def list_notifications(
    *,
    user: CurrentUser,
    session: DbSession,
    pagination: Pagination,
    unread_only: Annotated[bool, Query()] = False,
) -> NotificationPage:
    return notification_service.list_notifications(
        session, user.id, pagination, unread_only=unread_only
    )


@router.post("/read-all", status_code=status.HTTP_204_NO_CONTENT)
def read_all(user: CurrentUser, session: DbSession) -> None:
    notification_service.mark_all_read(session, user.id)


@router.post("/{notification_id}/read", status_code=status.HTTP_204_NO_CONTENT)
def read_one(notification_id: UUID, user: CurrentUser, session: DbSession) -> None:
    notification_service.mark_read(session, user.id, notification_id)
