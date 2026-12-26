from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.config import Settings, get_app_settings
from app.core.db import get_session
from app.core.i18n.translator import Locale, negotiate_locale
from app.core.pagination import Page, Pagination
from app.modules.applications import (
    info_service,
    list_service,
    review_service,
    service,
    stage_service,
    voting_service,
    walk_in,
)
from app.modules.applications.list_service import BoardQueue, ListFilters, Pipeline
from app.modules.applications.repository import ApplicationRepository
from app.modules.applications.schemas import (
    ApplicationListItem,
    ApplicationRead,
    ApplicationUpdate,
    CommentCreate,
    CommentRead,
    ConclusionRead,
    ConclusionWrite,
    DecisionCreate,
    DecisionRead,
    InfoRequestCreate,
    InfoRequestRead,
    InfoRequestRespond,
    StageAction,
    StagesRead,
    StatusHistoryEntry,
)
from app.modules.auth.public import CurrentUser, InviteLink, issue_invite
from app.modules.organizations.public import OrganizationRead, OrganizationUpdate
from app.modules.rules.public import StoredEvaluation

router = APIRouter(prefix="/applications", tags=["applications"])

DbSession = Annotated[Session, Depends(get_session)]


def request_locale(request: Request) -> Locale:
    return negotiate_locale(request.headers.get("accept-language"))


RequestLocale = Annotated[Locale, Depends(request_locale)]


class SubmitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    consent_accepted: bool


class WithdrawRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    reason: str | None = Field(default=None, max_length=2000)


class HistoryResponse(BaseModel):
    items: list[StatusHistoryEntry]


@router.get("")
def list_applications(
    user: CurrentUser,
    session: DbSession,
    pagination: Pagination,
    filters: Annotated[ListFilters, Query()],
    locale: RequestLocale,
) -> Page[ApplicationListItem]:
    items, total = list_service.page_applications(session, user, filters, pagination, locale)
    return Page(items=items, page=pagination.page, page_size=pagination.page_size, total=total)


@router.get("/{application_id}/stages")
def application_stages(
    application_id: UUID, user: CurrentUser, session: DbSession, locale: RequestLocale
) -> StagesRead:
    return stage_service.stages_read(session, user, application_id, locale)


@router.post("/{application_id}/stages/advance")
def advance_stage(
    application_id: UUID,
    payload: StageAction,
    user: CurrentUser,
    session: DbSession,
    locale: RequestLocale,
) -> ApplicationRead:
    application = stage_service.advance(session, user, application_id, payload)
    return stage_service.application_read(session, application, user, locale)


@router.post("/{application_id}/stages/return")
def return_stage(
    application_id: UUID,
    payload: StageAction,
    user: CurrentUser,
    session: DbSession,
    locale: RequestLocale,
) -> ApplicationRead:
    application = stage_service.go_back(session, user, application_id, payload)
    return stage_service.application_read(session, application, user, locale)


@router.get("/queue")
def board_queue(user: CurrentUser, session: DbSession, locale: RequestLocale) -> BoardQueue:
    return list_service.board_queue(session, user, locale)


@router.get("/pipeline")
def application_pipeline(
    user: CurrentUser,
    session: DbSession,
    locale: RequestLocale,
    *,
    mine: Annotated[bool, Query()] = False,
) -> Pipeline:
    return list_service.pipeline(session, user, locale, mine=mine)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_application(
    user: CurrentUser, session: DbSession, locale: RequestLocale
) -> ApplicationRead:
    return stage_service.application_read(
        session, service.create_draft(session, user), user, locale
    )


@router.post("/walk-in", status_code=status.HTTP_201_CREATED)
def enter_application(
    payload: walk_in.WalkInCreate, user: CurrentUser, session: DbSession, locale: RequestLocale
) -> ApplicationRead:
    return stage_service.application_read(
        session, walk_in.create_walk_in(session, user, payload), user, locale
    )


@router.get("/{application_id}/company")
def read_company(application_id: UUID, user: CurrentUser, session: DbSession) -> OrganizationRead:
    return walk_in.read_company(session, user, application_id)


@router.patch("/{application_id}/company")
def change_company(
    application_id: UUID, payload: OrganizationUpdate, user: CurrentUser, session: DbSession
) -> OrganizationRead:
    return walk_in.change_company(session, user, application_id, payload)


@router.post("/{application_id}/invite", status_code=status.HTTP_201_CREATED)
def invite_company(
    application_id: UUID,
    user: CurrentUser,
    session: DbSession,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> InviteLink:
    organization_id = walk_in.company_to_invite(session, user, application_id)
    return issue_invite(session, settings, user, organization_id)


@router.get("/{application_id}")
def read_application(
    application_id: UUID, user: CurrentUser, session: DbSession, locale: RequestLocale
) -> ApplicationRead:
    application = service.get_accessible_application(session, user, application_id)
    return stage_service.application_read(session, application, user, locale)


@router.patch("/{application_id}")
def update_application(
    application_id: UUID,
    changes: ApplicationUpdate,
    user: CurrentUser,
    session: DbSession,
    locale: RequestLocale,
) -> ApplicationRead:
    application = service.update_draft(session, user, application_id, changes)
    return stage_service.application_read(session, application, user, locale)


@router.post("/{application_id}/submit")
def submit_application(
    application_id: UUID,
    payload: SubmitRequest,
    user: CurrentUser,
    session: DbSession,
    locale: RequestLocale,
) -> ApplicationRead:
    application = service.submit(
        session, user, application_id, consent_accepted=payload.consent_accepted
    )
    return stage_service.application_read(session, application, user, locale)


@router.post("/{application_id}/withdraw")
def withdraw_application(
    application_id: UUID,
    payload: WithdrawRequest,
    user: CurrentUser,
    session: DbSession,
    locale: RequestLocale,
) -> ApplicationRead:
    application = service.withdraw(session, user, application_id, payload.reason)
    return stage_service.application_read(session, application, user, locale)


@router.get("/{application_id}/history")
def application_history(
    application_id: UUID, user: CurrentUser, session: DbSession
) -> HistoryResponse:
    service.not_for_experts(user)
    application = service.get_accessible_application(session, user, application_id)
    entries = ApplicationRepository(session).history(application.id)
    return HistoryResponse(items=[StatusHistoryEntry.model_validate(item) for item in entries])


@router.get("/{application_id}/rule-evaluation")
def read_rule_evaluation(
    application_id: UUID, user: CurrentUser, session: DbSession, locale: RequestLocale
) -> StoredEvaluation:
    return service.evaluation_of(session, user, application_id, locale)


@router.post("/{application_id}/rule-evaluation", status_code=status.HTTP_201_CREATED)
def rerun_rule_evaluation(
    application_id: UUID, user: CurrentUser, session: DbSession, locale: RequestLocale
) -> StoredEvaluation:
    service.reevaluate(session, user, application_id)
    return service.evaluation_of(session, user, application_id, locale)


class InfoRequestList(BaseModel):
    items: list[InfoRequestRead]


@router.get("/{application_id}/info-requests")
def list_info_requests(
    application_id: UUID, user: CurrentUser, session: DbSession
) -> InfoRequestList:
    items = info_service.list_info_requests(session, user, application_id)
    return InfoRequestList(items=[InfoRequestRead.model_validate(item) for item in items])


@router.post("/{application_id}/info-requests", status_code=status.HTTP_201_CREATED)
def create_info_request(
    application_id: UUID, payload: InfoRequestCreate, user: CurrentUser, session: DbSession
) -> InfoRequestRead:
    request = info_service.create_info_request(session, user, application_id, payload)
    return InfoRequestRead.model_validate(request)


@router.post("/{application_id}/info-requests/{request_id}/respond")
def respond_to_info_request(
    application_id: UUID,
    request_id: UUID,
    payload: InfoRequestRespond,
    user: CurrentUser,
    session: DbSession,
) -> InfoRequestRead:
    request = info_service.respond_to_info_request(
        session, user, application_id, request_id, payload
    )
    return InfoRequestRead.model_validate(request)


@router.post("/{application_id}/info-requests/{request_id}/cancel")
def cancel_info_request(
    application_id: UUID, request_id: UUID, user: CurrentUser, session: DbSession
) -> InfoRequestRead:
    request = info_service.cancel_info_request(session, user, application_id, request_id)
    return InfoRequestRead.model_validate(request)


class CommentList(BaseModel):
    items: list[CommentRead]


@router.post("/{application_id}/assign")
def assign_application(
    application_id: UUID, user: CurrentUser, session: DbSession, locale: RequestLocale
) -> ApplicationRead:
    return stage_service.application_read(
        session, review_service.assign(session, user, application_id), user, locale
    )


@router.get("/{application_id}/comments")
def list_comments(application_id: UUID, user: CurrentUser, session: DbSession) -> CommentList:
    return CommentList(items=review_service.list_comments(session, user, application_id))


@router.post("/{application_id}/comments", status_code=status.HTTP_201_CREATED)
def add_comment(
    application_id: UUID, payload: CommentCreate, user: CurrentUser, session: DbSession
) -> CommentRead:
    return review_service.add_comment(session, user, application_id, payload)


@router.get("/{application_id}/conclusion")
def read_conclusion(
    application_id: UUID, user: CurrentUser, session: DbSession
) -> ConclusionRead | None:
    conclusion = review_service.get_conclusion(session, user, application_id)
    return None if conclusion is None else ConclusionRead.model_validate(conclusion)


@router.put("/{application_id}/conclusion")
def write_conclusion(
    application_id: UUID, payload: ConclusionWrite, user: CurrentUser, session: DbSession
) -> ConclusionRead:
    conclusion = review_service.write_conclusion(session, user, application_id, payload)
    return ConclusionRead.model_validate(conclusion)


@router.post("/{application_id}/send-to-committee")
def send_to_committee(
    application_id: UUID, user: CurrentUser, session: DbSession, locale: RequestLocale
) -> ApplicationRead:
    application = review_service.send_to_committee(session, user, application_id)
    return stage_service.application_read(session, application, user, locale)


@router.get("/{application_id}/decision")
def read_decision(
    application_id: UUID, user: CurrentUser, session: DbSession, locale: RequestLocale
) -> DecisionRead:
    decision = review_service.get_decision(session, user, application_id)
    read = DecisionRead.model_validate(decision)
    read.reasons = voting_service.decision_reasons(session, decision, locale)
    return read


@router.post("/{application_id}/decision", status_code=status.HTTP_201_CREATED)
def make_decision(
    application_id: UUID, payload: DecisionCreate, user: CurrentUser, session: DbSession
) -> DecisionRead:
    decision = review_service.make_decision(session, user, application_id, payload)
    return DecisionRead.model_validate(decision)


@router.get("/{application_id}/voting")
def read_voting(
    application_id: UUID, user: CurrentUser, session: DbSession
) -> voting_service.VotingRead:
    return voting_service.read_voting(session, user, application_id)


@router.post("/{application_id}/votes", status_code=status.HTTP_201_CREATED)
def cast_vote(
    application_id: UUID,
    payload: voting_service.VoteCreate,
    user: CurrentUser,
    session: DbSession,
) -> voting_service.VotingRead:
    return voting_service.cast_vote(session, user, application_id, payload)


@router.post("/{application_id}/voting/{position}/dissent")
def add_dissent(
    application_id: UUID,
    position: int,
    payload: voting_service.DissentCreate,
    user: CurrentUser,
    session: DbSession,
) -> voting_service.VotingRead:
    return voting_service.add_dissent(session, user, application_id, position, payload)


@router.post("/{application_id}/return")
def return_application(
    application_id: UUID,
    payload: voting_service.ReturnCreate,
    user: CurrentUser,
    session: DbSession,
    locale: RequestLocale,
) -> ApplicationRead:
    application = voting_service.return_application(session, user, application_id, payload)
    return stage_service.application_read(session, application, user, locale)
