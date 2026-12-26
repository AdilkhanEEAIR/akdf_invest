from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.rate_limit import CALENDAR_FILE_RULE, rate_limited
from app.modules.auth.public import require_roles
from app.modules.calendar import subscription
from app.modules.calendar.events import CalendarEvents, events_between
from app.modules.calendar.subscription import (
    SubscriptionRead,
    SubscriptionToken,
    SubscriptionWrite,
)
from app.modules.users.public import UserRead, UserRole

router = APIRouter(tags=["calendar"])

DbSession = Annotated[Session, Depends(get_session)]
Reader = Annotated[UserRead, Depends(require_roles(UserRole.ANALYST, UserRole.BOARD))]


@router.get("/calendar")
def list_events(
    user: Reader,
    session: DbSession,
    first: Annotated[date, Query(alias="from")],
    last: Annotated[date, Query(alias="to")],
    *,
    mine: bool = False,
) -> CalendarEvents:
    return events_between(session, user, first, last, mine=mine)


@router.get("/calendar/subscription")
def read_subscription(user: Reader, session: DbSession) -> SubscriptionRead:
    return subscription.subscription(session, user)


@router.post("/calendar/subscription", status_code=status.HTTP_201_CREATED)
def subscribe(data: SubscriptionWrite, user: Reader, session: DbSession) -> SubscriptionToken:
    return subscription.subscribe(session, user, data)


@router.delete("/calendar/subscription", status_code=status.HTTP_204_NO_CONTENT)
def unsubscribe(user: Reader, session: DbSession) -> None:
    subscription.unsubscribe(session, user)


@router.get("/calendar.ics", dependencies=[Depends(rate_limited(CALENDAR_FILE_RULE))])
def calendar_file(
    session: DbSession, token: Annotated[str, Query(min_length=1, max_length=100)]
) -> Response:
    return Response(
        subscription.calendar_file(session, token),
        media_type="text/calendar; charset=utf-8",
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )
