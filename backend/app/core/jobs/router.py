from collections.abc import Callable
from datetime import datetime
from typing import Annotated, Protocol
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.errors import AppError
from app.core.jobs.models import Job, JobStatus

STAFF_ROLES = frozenset({"analyst", "admin"})


class JobViewer(Protocol):
    @property
    def id(self) -> UUID: ...

    @property
    def role(self) -> str: ...


class JobRead(BaseModel):
    id: UUID
    kind: str
    status: JobStatus
    attempts: int
    error_code: str | None
    finished_at: datetime | None


def build_jobs_router(current_user: Callable[..., JobViewer]) -> APIRouter:
    router = APIRouter(prefix="/jobs", tags=["jobs"])
    viewer_dependency = Annotated[JobViewer, Depends(current_user)]

    @router.get("/{job_id}")
    def read_job(
        job_id: UUID,
        user: viewer_dependency,
        session: Annotated[Session, Depends(get_session)],
    ) -> JobRead:
        job = session.get(Job, job_id)
        if job is None or (user.role not in STAFF_ROLES and job.created_by_id != user.id):
            raise AppError("resource.not_found", 404)
        return JobRead(
            id=job.id,
            kind=job.kind,
            status=JobStatus(job.status),
            attempts=job.attempts,
            error_code=job.error_code,
            finished_at=job.finished_at,
        )

    return router
