from uuid import UUID

from fastapi import APIRouter, status

from app.modules.applications import experts
from app.modules.applications.experts import (
    ApplicationOpinions,
    ExpertList,
    OpinionList,
    OpinionRead,
    OpinionRequest,
    OpinionSubmit,
)
from app.modules.applications.router import DbSession
from app.modules.auth.public import CurrentUser

router = APIRouter(tags=["experts"])


@router.get("/applications/{application_id}/expert-opinions")
def list_opinions(
    application_id: UUID, user: CurrentUser, session: DbSession
) -> ApplicationOpinions:
    return experts.list_opinions(session, user, application_id)


@router.post("/applications/{application_id}/expert-opinions", status_code=status.HTTP_201_CREATED)
def request_opinion(
    application_id: UUID, payload: OpinionRequest, user: CurrentUser, session: DbSession
) -> OpinionRead:
    return experts.request_opinion(session, user, application_id, payload)


@router.get("/expert-opinions")
def own_opinions(user: CurrentUser, session: DbSession) -> OpinionList:
    return OpinionList(items=experts.own_opinions(session, user))


@router.delete("/expert-opinions/{opinion_id}", status_code=status.HTTP_204_NO_CONTENT)
def cancel_opinion(opinion_id: UUID, user: CurrentUser, session: DbSession) -> None:
    experts.cancel_opinion(session, user, opinion_id)


@router.post("/expert-opinions/{opinion_id}/submit")
def submit_opinion(
    opinion_id: UUID, payload: OpinionSubmit, user: CurrentUser, session: DbSession
) -> OpinionRead:
    return experts.submit_opinion(session, user, opinion_id, payload)


@router.get("/experts")
def list_experts(user: CurrentUser, session: DbSession) -> ExpertList:
    return ExpertList(items=experts.list_experts(session, user))
