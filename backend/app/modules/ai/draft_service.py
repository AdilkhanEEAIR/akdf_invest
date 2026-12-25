from datetime import datetime
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.jobs.public import Job, JobStatus
from app.modules.ai.analysis_service import (
    JOB_KINDS,
    PREPARERS,
    RunRequest,
    current_analysis,
    enqueue_analysis,
    run_number,
)
from app.modules.ai.models import AIAnalysis, AnalysisKind, AnalysisStatus
from app.modules.ai.schemas import DraftResult
from app.modules.applications.public import ApplicationStatus, application_facts

KIND = AnalysisKind.CONCLUSION_DRAFT
DRAFT_STATUSES = frozenset({ApplicationStatus.IN_REVIEW, ApplicationStatus.INFO_REQUESTED})
ACTIVE_JOBS = (JobStatus.QUEUED, JobStatus.RUNNING)


class ConclusionDraftRead(BaseModel):
    status: AnalysisStatus
    content: DraftResult | None
    is_stale: bool
    provider: str | None
    model: str | None
    error_code: str | None
    updated_at: datetime


class ConclusionDraftView(BaseModel):
    available: bool
    draft: ConclusionDraftRead | None


def _status(session: Session, application_id: UUID) -> ApplicationStatus:
    facts = application_facts(session, application_id)
    if facts is None or facts.status == ApplicationStatus.DRAFT:
        raise AppError("resource.not_found", 404)
    return facts.status


def _read(analysis: AIAnalysis, digest: str | None) -> ConclusionDraftRead:
    return ConclusionDraftRead(
        status=AnalysisStatus(analysis.status),
        content=DraftResult.model_validate(analysis.result) if analysis.result else None,
        is_stale=digest is not None and digest != analysis.input_hash,
        provider=analysis.provider,
        model=analysis.model,
        error_code=analysis.error_code,
        updated_at=analysis.updated_at,
    )


def conclusion_draft(session: Session, application_id: UUID) -> ConclusionDraftView:
    status = _status(session, application_id)
    prepared = PREPARERS[KIND](session, application_id)
    analysis = current_analysis(session, application_id, KIND)
    return ConclusionDraftView(
        available=status in DRAFT_STATUSES and prepared is not None,
        draft=_read(analysis, prepared.digest if prepared else None) if analysis else None,
    )


def request_draft(session: Session, application_id: UUID, user_id: UUID) -> UUID:
    if _status(session, application_id) not in DRAFT_STATUSES:
        raise AppError("application.invalid_transition", 409)
    active = session.scalars(
        select(Job).where(
            Job.application_id == application_id,
            Job.kind == JOB_KINDS[KIND],
            Job.status.in_(ACTIVE_JOBS),
        )
    ).first()
    if active is not None:
        return active.id
    number = run_number(session, application_id, KIND)
    job = enqueue_analysis(session, RunRequest(application_id, KIND, number, user_id))
    if job is None:
        raise AppError("ai.input_missing", 409)
    session.commit()
    return job.id
