from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.errors import AppError
from app.modules.ai.analysis_service import AnalysisRead, current_analyses, run_manually
from app.modules.ai.models import AnalysisKind
from app.modules.applications.public import application_facts
from app.modules.auth.public import require_roles
from app.modules.users.public import UserRead, UserRole

router = APIRouter(prefix="/applications/{application_id}/ai-analysis", tags=["ai"])

DbSession = Annotated[Session, Depends(get_session)]
Reviewer = Annotated[
    UserRead, Depends(require_roles(UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN))
]
Analyst = Annotated[UserRead, Depends(require_roles(UserRole.ANALYST))]


class AnalysisList(BaseModel):
    items: list[AnalysisRead]


class RunAnalysis(BaseModel):
    kinds: list[AnalysisKind] = Field(default_factory=list, max_length=4)


class RunStarted(BaseModel):
    job_ids: list[UUID]


@router.get("")
def list_analyses(application_id: UUID, _: Reviewer, session: DbSession) -> AnalysisList:
    if application_facts(session, application_id) is None:
        raise AppError("resource.not_found", 404)
    return AnalysisList(items=current_analyses(session, application_id))


@router.post("/run", status_code=status.HTTP_202_ACCEPTED)
def run_analysis(
    application_id: UUID, body: RunAnalysis, user: Analyst, session: DbSession
) -> RunStarted:
    kinds = list(dict.fromkeys(body.kinds))
    return RunStarted(job_ids=run_manually(session, application_id, kinds, user.id))
