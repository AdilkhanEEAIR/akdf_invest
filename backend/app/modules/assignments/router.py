from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.pagination import Pagination
from app.modules.assignments import reading, service
from app.modules.assignments.reading import AssignmentPage, AssignmentRead, PeopleList
from app.modules.auth.public import CurrentUser

router = APIRouter(prefix="/assignments", tags=["assignments"])

DbSession = Annotated[Session, Depends(get_session)]


@router.get("")
def list_assignments(
    user: CurrentUser,
    session: DbSession,
    pagination: Pagination,
    box: reading.Box = "mine",
    state: reading.State = "active",
) -> AssignmentPage:
    return reading.list_assignments(session, user, box, state, pagination)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_assignment(
    data: service.AssignmentCreate, user: CurrentUser, session: DbSession
) -> AssignmentRead:
    return service.create(session, user, data)


@router.get("/people")
def list_people(user: CurrentUser, session: DbSession) -> PeopleList:
    return reading.people(session, user)


@router.get("/{assignment_id}")
def read_assignment(assignment_id: UUID, user: CurrentUser, session: DbSession) -> AssignmentRead:
    return service.read_one(session, user, assignment_id)


@router.post("/{assignment_id}/finish")
def finish_assignment(
    assignment_id: UUID, data: service.AssignmentFinish, user: CurrentUser, session: DbSession
) -> AssignmentRead:
    return service.finish(session, user, assignment_id, data)


@router.post("/{assignment_id}/accept")
def accept_assignment(assignment_id: UUID, user: CurrentUser, session: DbSession) -> AssignmentRead:
    return service.accept(session, user, assignment_id)


@router.post("/{assignment_id}/return")
def return_assignment(
    assignment_id: UUID, data: service.AssignmentReturn, user: CurrentUser, session: DbSession
) -> AssignmentRead:
    return service.send_back(session, user, assignment_id, data)


@router.post("/{assignment_id}/cancel")
def cancel_assignment(
    assignment_id: UUID, data: service.AssignmentCancel, user: CurrentUser, session: DbSession
) -> AssignmentRead:
    return service.cancel(session, user, assignment_id, data)
