import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import CursorResult, select, update
from sqlalchemy.orm import Session

from app.core import clock
from app.core.jobs.models import Job, JobStatus
from app.core.request_context import current_request_id

BASE_DELAY_SECONDS = 30
MAX_DELAY_SECONDS = 900
JITTER = 0.2
_random = secrets.SystemRandom()


@dataclass(frozen=True)
class NewJob:
    kind: str
    payload: dict[str, Any]
    max_attempts: int
    dedupe_key: str | None = None
    application_id: UUID | None = None
    created_by_id: UUID | None = None
    priority: int = 100
    run_after: datetime | None = None


def enqueue(session: Session, new: NewJob) -> Job:
    if new.dedupe_key is not None:
        existing = session.scalars(select(Job).where(Job.dedupe_key == new.dedupe_key)).first()
        if existing is not None:
            return existing
    job = Job(
        kind=new.kind,
        payload=new.payload,
        max_attempts=new.max_attempts,
        dedupe_key=new.dedupe_key,
        application_id=new.application_id,
        created_by_id=new.created_by_id,
        priority=new.priority,
        run_after=new.run_after or clock.utc_now(),
        request_id=current_request_id(),
    )
    session.add(job)
    session.flush()
    return job


def retry_delay(attempts: int) -> timedelta:
    base = min(BASE_DELAY_SECONDS * 2 ** max(attempts - 1, 0), MAX_DELAY_SECONDS)
    return timedelta(seconds=base * (1 + _random.uniform(0, JITTER)))


def claim_next(session: Session, worker_id: str) -> Job | None:
    now = clock.utc_now()
    candidate = session.scalars(
        select(Job.id)
        .where(Job.status == JobStatus.QUEUED, Job.run_after <= now)
        .order_by(Job.priority, Job.created_at)
        .limit(1)
    ).first()
    if candidate is None:
        return None
    claimed = session.execute(
        update(Job)
        .where(Job.id == candidate, Job.status == JobStatus.QUEUED)
        .values(
            status=JobStatus.RUNNING,
            locked_by=worker_id,
            locked_at=now,
            started_at=now,
            attempts=Job.attempts + 1,
        )
    )
    session.commit()
    if not isinstance(claimed, CursorResult) or claimed.rowcount != 1:
        return None
    return session.get(Job, candidate, populate_existing=True)


def mark_succeeded(session: Session, job: Job, result: dict[str, Any] | None) -> None:
    job.status = JobStatus.SUCCEEDED
    job.result = result
    job.finished_at = clock.utc_now()
    job.locked_by = None
    job.locked_at = None
    session.commit()


def mark_failed(session: Session, job: Job, code: str, message: str, *, permanent: bool) -> None:
    job.error_code = code
    job.error_message = message[:500]
    job.locked_by = None
    job.locked_at = None
    if permanent or job.attempts >= job.max_attempts:
        job.status = JobStatus.FAILED
        job.finished_at = clock.utc_now()
    else:
        job.status = JobStatus.QUEUED
        job.run_after = clock.utc_now() + retry_delay(job.attempts)
    session.commit()


def release_stale(session: Session, lock_timeout: timedelta, now: datetime | None = None) -> int:
    moment = now or clock.utc_now()
    released = session.execute(
        update(Job)
        .where(Job.status == JobStatus.RUNNING, Job.locked_at < moment - lock_timeout)
        .values(status=JobStatus.QUEUED, locked_by=None, locked_at=None)
    )
    session.commit()
    return released.rowcount if isinstance(released, CursorResult) else 0
