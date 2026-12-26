from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, status

from app.modules.applications import meetings
from app.modules.applications.meetings import Candidates, MeetingList, MeetingRead, MeetingWrite
from app.modules.applications.router import DbSession
from app.modules.auth.public import CurrentUser

router = APIRouter(prefix="/meetings", tags=["meetings"])


@router.get("")
def list_meetings(user: CurrentUser, session: DbSession) -> MeetingList:
    return MeetingList(items=meetings.list_meetings(session, user))


@router.get("/candidates")
def candidates(
    user: CurrentUser, session: DbSession, meeting_id: Annotated[UUID | None, Query()] = None
) -> Candidates:
    return meetings.candidates(session, user, meeting_id)


@router.get("/{meeting_id}")
def get_meeting(meeting_id: UUID, user: CurrentUser, session: DbSession) -> MeetingRead:
    return meetings.get_meeting(session, user, meeting_id)


@router.post("", status_code=status.HTTP_201_CREATED)
def plan_meeting(payload: MeetingWrite, user: CurrentUser, session: DbSession) -> MeetingRead:
    return meetings.plan_meeting(session, user, payload)


@router.put("/{meeting_id}")
def change_meeting(
    meeting_id: UUID, payload: MeetingWrite, user: CurrentUser, session: DbSession
) -> MeetingRead:
    return meetings.change_meeting(session, user, meeting_id, payload)


@router.post("/{meeting_id}/hold")
def hold_meeting(meeting_id: UUID, user: CurrentUser, session: DbSession) -> MeetingRead:
    return meetings.hold_meeting(session, user, meeting_id)


@router.post("/{meeting_id}/cancel")
def cancel_meeting(meeting_id: UUID, user: CurrentUser, session: DbSession) -> MeetingRead:
    return meetings.cancel_meeting(session, user, meeting_id)
