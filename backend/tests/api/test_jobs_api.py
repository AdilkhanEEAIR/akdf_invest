from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.jobs.public import NewJob, enqueue
from app.modules.users.models import User
from tests.api.auth_helpers import register


def test_job_status_is_visible_to_its_creator_and_staff(
    client: TestClient, analyst: TestClient, db_session: Session
) -> None:
    register(client)
    owner = db_session.query(User).filter(User.email == "owner@example.test").one()
    job = enqueue(
        db_session, NewJob(kind="demo.ok", payload={}, max_attempts=3, created_by_id=owner.id)
    )
    foreign = enqueue(db_session, NewJob(kind="demo.ok", payload={}, max_attempts=3))
    db_session.commit()

    mine = client.get(f"/api/v1/jobs/{job.id}")

    assert mine.status_code == 200
    assert mine.json()["status"] == "queued"
    assert mine.json()["attempts"] == 0
    assert client.get(f"/api/v1/jobs/{foreign.id}").status_code == 404
    assert analyst.get(f"/api/v1/jobs/{foreign.id}").status_code == 200
