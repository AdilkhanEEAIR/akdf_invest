from datetime import UTC, date, datetime, timedelta
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.jobs.public import Job, Worker
from app.modules.applications.models import Application
from app.modules.applications.public import check_deadlines, run_prescreening
from app.modules.users.models import Notification
from tests.api.application_helpers import attach_documents, create, fields, submitted
from tests.api.auth_helpers import CLIENT
from tests.api.test_review_api import url


def deadline_notes(session: Session) -> list[Notification]:
    session.expire_all()
    return list(
        session.scalars(
            select(Notification).where(Notification.type == "application.deadline_approaching")
        )
    )


def due_in(session: Session, application_id: str, days: int, now: datetime) -> Application:
    application = session.get(Application, UUID(application_id))
    assert application is not None
    application.decision_due_at = now + timedelta(days=days)
    return application


def test_assigned_applications_near_their_deadline_are_flagged_once(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    near = submitted(applicant, db_session)
    far = submitted(applicant, db_session)
    unassigned = submitted(applicant, db_session)
    analyst.post(url(near, "/assign"), headers=CLIENT)
    analyst.post(url(far, "/assign"), headers=CLIENT)
    now = datetime.now(UTC)
    flagged = due_in(db_session, near, 5, now)
    due_in(db_session, far, 30, now)
    due_in(db_session, unassigned, 3, now)
    db_session.commit()

    assert check_deadlines(db_session, now) == {"notified": 1, "stage_notified": 0, "reminded": 0}
    assert check_deadlines(db_session, now + timedelta(hours=1)) == {
        "notified": 0,
        "stage_notified": 0,
        "reminded": 0,
    }

    [note] = deadline_notes(db_session)
    assert str(note.application_id) == near
    assert note.user_id == flagged.assigned_analyst_id


def test_submission_answers_at_once_and_the_job_finishes_the_check(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    application_id = create(applicant)
    applicant.patch(url(application_id), json=fields(db_session), headers=CLIENT)
    attach_documents(applicant, application_id)

    response = applicant.post(
        url(application_id, "/submit"), json={"consent_accepted": True}, headers=CLIENT
    )
    applicant.post(url(application_id, "/withdraw"), json={"reason": "Передумали"}, headers=CLIENT)

    assert response.json()["status"] == "submitted"
    assert run_prescreening(db_session, UUID(application_id)) == {"skipped": "withdrawn"}
    worker: Worker = app.state.worker
    while worker.run_once():
        pass
    job = db_session.scalars(select(Job).where(Job.kind == "prescreening.run")).one()
    db_session.refresh(job)
    assert (job.status, job.result) == ("succeeded", {"skipped": "withdrawn"})


@pytest.fixture
def daily_worker(app: FastAPI, client: TestClient) -> Worker:
    assert client.app is app
    worker: Worker = app.state.worker
    return Worker(
        worker.session_factory,
        worker.registry,
        poll_interval=0.1,
        lock_timeout=timedelta(minutes=10),
        daily_kinds=("deadline.check",),
    )


def test_the_deadline_check_is_queued_once_a_day(
    daily_worker: Worker, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(clock, "utc_now", lambda: datetime(2026, 12, 12, 8, tzinfo=UTC))
    daily_worker.schedule_daily()
    daily_worker.schedule_daily()
    monkeypatch.setattr(clock, "utc_now", lambda: datetime(2026, 12, 13, 8, tzinfo=UTC))
    daily_worker.schedule_daily()
    daily_worker._scheduled_on = date(2026, 12, 1)
    daily_worker.schedule_daily()
    while daily_worker.run_once():
        pass

    jobs = list(db_session.scalars(select(Job).order_by(Job.dedupe_key)))
    assert [(job.kind, job.dedupe_key, job.status) for job in jobs] == [
        ("deadline.check", "deadline:2026-12-12", "succeeded"),
        ("deadline.check", "deadline:2026-12-13", "succeeded"),
    ]
    assert jobs[0].result == {"notified": 0, "stage_notified": 0, "reminded": 0}
