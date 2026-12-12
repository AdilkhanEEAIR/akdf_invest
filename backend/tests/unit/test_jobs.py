import time
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from sqlalchemy.orm import Session

from app.core import clock
from app.core.db import Database
from app.core.jobs.models import Job, JobStatus
from app.core.jobs.public import JobRegistry, NewJob, PermanentJobError, Worker, enqueue
from app.core.jobs.queue import claim_next, release_stale, retry_delay


def ok_handler(_session: Session, job: Job) -> dict[str, Any]:
    return {"echo": job.payload["value"]}


def broken_handler(_session: Session, _job: Job) -> None:
    msg = "temporary outage"
    raise RuntimeError(msg)


def permanent_handler(_session: Session, _job: Job) -> None:
    raise PermanentJobError("document.no_text_layer")


def worker_for(database: Database, **handlers: Any) -> Worker:
    registry = JobRegistry()
    for kind, handler in handlers.items():
        registry.register(kind.replace("_", "."), handler)
    return Worker(
        database.session_factory,
        registry,
        poll_interval=0.05,
        lock_timeout=timedelta(minutes=10),
    )


def add(session: Session, kind: str, attempts: int = 3, **extra: Any) -> Job:
    job = enqueue(session, NewJob(kind=kind, payload={"value": 7}, max_attempts=attempts, **extra))
    session.commit()
    return job


def reload(database: Database, job: Job) -> Job:
    with database.session_factory() as session:
        found = session.get(Job, job.id)
        assert found is not None
        return found


def test_the_same_dedupe_key_returns_the_existing_job(db_session: Session) -> None:
    first = add(db_session, "demo.ok", dedupe_key="demo:1")
    second = add(db_session, "demo.ok", dedupe_key="demo:1")

    assert first.id == second.id


def test_a_job_is_claimed_and_succeeds(db_session: Session, migrated_database: Database) -> None:
    job = add(db_session, "demo.ok")

    processed = worker_for(migrated_database, demo_ok=ok_handler).run_once()

    done = reload(migrated_database, job)
    assert processed
    assert done.status == JobStatus.SUCCEEDED
    assert done.result == {"echo": 7}
    assert done.attempts == 1
    assert done.locked_by is None


def test_a_failure_is_retried_with_a_delay_until_attempts_run_out(
    db_session: Session, migrated_database: Database
) -> None:
    job = add(db_session, "demo.broken", attempts=2)
    worker = worker_for(migrated_database, demo_broken=broken_handler)

    worker.run_once()
    retried = reload(migrated_database, job)
    assert retried.status == JobStatus.QUEUED
    assert retried.error_code == "job.error"
    assert retried.run_after >= clock.utc_now() + timedelta(seconds=29)
    assert not worker.run_once()

    with migrated_database.session_factory() as session:
        stored = session.get(Job, job.id)
        assert stored is not None
        stored.run_after = clock.utc_now() - timedelta(seconds=1)
        session.commit()
    worker.run_once()
    assert reload(migrated_database, job).status == JobStatus.FAILED


def test_permanent_errors_and_unknown_kinds_fail_at_once(
    db_session: Session, migrated_database: Database
) -> None:
    permanent = add(db_session, "demo.permanent")
    unknown = add(db_session, "demo.unknown")
    worker = worker_for(migrated_database, demo_permanent=permanent_handler)

    worker.run_once()
    worker.run_once()

    assert reload(migrated_database, permanent).error_code == "document.no_text_layer"
    assert reload(migrated_database, permanent).status == JobStatus.FAILED
    assert reload(migrated_database, unknown).error_code == "job.unknown_kind"


def test_priority_and_run_after_decide_the_order(db_session: Session) -> None:
    later = add(db_session, "demo.ok", priority=200)
    sooner = add(db_session, "demo.ok", priority=10)
    waiting = add(db_session, "demo.ok", priority=1)
    waiting.run_after = clock.utc_now() + timedelta(minutes=5)
    db_session.commit()

    first = claim_next(db_session, "test")
    second = claim_next(db_session, "test")

    assert first is not None
    assert second is not None
    assert [first.id, second.id] == [sooner.id, later.id]
    assert claim_next(db_session, "test") is None


def test_a_stuck_job_returns_to_the_queue(db_session: Session) -> None:
    job = add(db_session, "demo.ok")
    claimed = claim_next(db_session, "crashed-worker")
    assert claimed is not None
    claimed.locked_at = datetime(2020, 1, 1, tzinfo=UTC)
    db_session.commit()

    released = release_stale(db_session, timedelta(minutes=10))

    db_session.refresh(job)
    assert released == 1
    assert job.status == JobStatus.QUEUED
    assert job.locked_by is None


@pytest.mark.parametrize(("attempts", "low", "high"), [(1, 30, 36), (3, 120, 144), (9, 900, 1080)])
def test_retry_delay_grows_and_is_capped(attempts: int, low: int, high: int) -> None:
    seconds = retry_delay(attempts).total_seconds()

    assert low <= seconds <= high


def test_the_worker_thread_processes_jobs_in_the_background(
    db_session: Session, migrated_database: Database
) -> None:
    job = add(db_session, "demo.ok")
    worker = worker_for(migrated_database, demo_ok=ok_handler)

    worker.start()
    deadline = time.monotonic() + 5
    while (
        reload(migrated_database, job).status != JobStatus.SUCCEEDED and time.monotonic() < deadline
    ):
        time.sleep(0.05)
    worker.stop()

    assert reload(migrated_database, job).status == JobStatus.SUCCEEDED
    assert not worker.is_running()
