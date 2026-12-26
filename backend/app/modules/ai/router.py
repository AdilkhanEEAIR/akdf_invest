from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Request, status
from pydantic import AfterValidator, BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.errors import AppError
from app.core.rate_limit import MEETING_NOTES_RULE, PROJECT_QUESTION_RULE, rate_limited
from app.modules.ai.analysis_service import (
    ALL_KINDS,
    AnalysisRead,
    current_analyses,
    current_analysis,
    run_manually,
)
from app.modules.ai.draft_service import ConclusionDraftView, conclusion_draft, request_draft
from app.modules.ai.meeting_notes import MeetingNotes, NotesInput, read_notes
from app.modules.ai.models import AnalysisKind
from app.modules.ai.project_questions import (
    ProjectQuestionList,
    ProjectQuestionRead,
    QuestionInput,
    ask_question,
    list_questions,
)
from app.modules.ai.schemas import ComparisonResult, ComparisonRow
from app.modules.ai.types import LLMGateway
from app.modules.applications.public import application_facts
from app.modules.auth.public import require_roles
from app.modules.users.public import UserRead, UserRole

router = APIRouter(prefix="/applications/{application_id}", tags=["ai"])

DbSession = Annotated[Session, Depends(get_session)]
Reviewer = Annotated[
    UserRead, Depends(require_roles(UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN))
]
Analyst = Annotated[UserRead, Depends(require_roles(UserRole.ANALYST))]
Asker = Annotated[UserRead, Depends(require_roles(UserRole.ANALYST, UserRole.BOARD))]


def get_gateway(request: Request) -> LLMGateway:
    gateway: LLMGateway = request.app.state.gateway
    return gateway


Gateway = Annotated[LLMGateway, Depends(get_gateway)]


class AnalysisList(BaseModel):
    items: list[AnalysisRead]


def _reviewed_kind(kind: AnalysisKind) -> AnalysisKind:
    if kind not in ALL_KINDS:
        msg = "this kind has its own route"
        raise ValueError(msg)
    return kind


ReviewedKind = Annotated[AnalysisKind, AfterValidator(_reviewed_kind)]


class RunAnalysis(BaseModel):
    kinds: list[ReviewedKind] = Field(default_factory=list, max_length=len(AnalysisKind))


class RunStarted(BaseModel):
    job_ids: list[UUID]


@router.get("/ai-analysis")
def list_analyses(application_id: UUID, _: Reviewer, session: DbSession) -> AnalysisList:
    if application_facts(session, application_id) is None:
        raise AppError("resource.not_found", 404)
    return AnalysisList(items=current_analyses(session, application_id))


@router.post("/ai-analysis/run", status_code=status.HTTP_202_ACCEPTED)
def run_analysis(
    application_id: UUID, body: RunAnalysis, user: Analyst, session: DbSession
) -> RunStarted:
    kinds = list(dict.fromkeys(body.kinds))
    return RunStarted(job_ids=run_manually(session, application_id, kinds, user.id))


class DraftStarted(BaseModel):
    job_id: UUID


@router.get("/conclusion-draft")
def read_draft(application_id: UUID, _: Analyst, session: DbSession) -> ConclusionDraftView:
    return conclusion_draft(session, application_id)


@router.post("/conclusion-draft", status_code=status.HTTP_202_ACCEPTED)
def start_draft(application_id: UUID, user: Analyst, session: DbSession) -> DraftStarted:
    return DraftStarted(job_id=request_draft(session, application_id, user.id))


@router.post("/meeting-notes", dependencies=[Depends(rate_limited(MEETING_NOTES_RULE))])
def meeting_notes(
    application_id: UUID, data: NotesInput, _: Analyst, session: DbSession, gateway: Gateway
) -> MeetingNotes:
    if application_facts(session, application_id) is None:
        raise AppError("resource.not_found", 404)
    return read_notes(gateway, application_id, data)


@router.get("/project-questions")
def project_questions(application_id: UUID, user: Asker, session: DbSession) -> ProjectQuestionList:
    return list_questions(session, user, application_id)


@router.post(
    "/project-questions",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limited(PROJECT_QUESTION_RULE))],
)
def ask_about_project(
    application_id: UUID, data: QuestionInput, user: Asker, session: DbSession, gateway: Gateway
) -> ProjectQuestionRead:
    return ask_question(session, gateway, user, application_id, data)


ComparisonState = Literal["not_started", "pending", "running", "succeeded", "failed"]


class ComparisonView(BaseModel):
    status: ComparisonState
    rows: list[ComparisonRow]
    tolerance_percent: float | None
    explanations_available: bool | None
    error_code: str | None


@router.get("/comparison")
def comparison(application_id: UUID, _: Reviewer, session: DbSession) -> ComparisonView:
    if application_facts(session, application_id) is None:
        raise AppError("resource.not_found", 404)
    analysis = current_analysis(session, application_id, AnalysisKind.COMPARISON)
    if analysis is None:
        return ComparisonView(
            status="not_started",
            rows=[],
            tolerance_percent=None,
            explanations_available=None,
            error_code=None,
        )
    result = ComparisonResult.model_validate(analysis.result) if analysis.result else None
    return ComparisonView(
        status=AnalysisRead.model_validate(analysis).status.value,
        rows=result.rows if result else [],
        tolerance_percent=result.tolerance_percent if result else None,
        explanations_available=result.explanations_available if result else None,
        error_code=analysis.error_code,
    )
