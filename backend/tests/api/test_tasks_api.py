from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, event, select
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.applications.models import Application, ReviewStage
from app.modules.applications.tasks import TaskKind, TaskReason, personal_tasks
from app.modules.users.models import User
from app.modules.users.public import UserRead
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.document_helpers import accept_all
from tests.api.test_info_requests_api import ask
from tests.api.test_review_api import conclude, to_committee, to_last_review_stage, url
from tests.api.test_voting_api import PROPOSAL


def tasks(client: TestClient, locale: str = "ru") -> dict[str, Any]:
    response = client.get("/api/v1/tasks", headers={"Accept-Language": locale})
    assert response.status_code == 200
    body: dict[str, Any] = response.json()
    return body


def kinds(client: TestClient) -> list[str]:
    items = tasks(client)["items"]
    return [reason["kind"] for reason in items[0]["reasons"]] if items else []


def set_due(session: Session, application_id: str, due_at: datetime) -> None:
    session.expire_all()
    stage = session.scalars(
        select(ReviewStage).where(
            ReviewStage.application_id == UUID(application_id), ReviewStage.finished_at.is_(None)
        )
    ).one()
    stage.due_at = due_at
    session.commit()


@pytest.fixture
def taken(applicant: TestClient, analyst: TestClient, db_session: Session) -> str:
    application_id = submitted(applicant, db_session)
    assert analyst.post(url(application_id, "/assign"), headers=CLIENT).status_code == 200
    set_due(db_session, application_id, clock.utc_now() + timedelta(days=30))
    return application_id


def test_a_free_application_waits_for_any_analyst(
    applicant: TestClient, analyst: TestClient, staff_login: StaffLogin, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    colleague = staff_login("analyst", "second@example.test")

    assert kinds(analyst) == ["unassigned"]
    assert kinds(colleague) == ["unassigned"]

    analyst.post(url(application_id, "/assign"), headers=CLIENT)

    assert "unassigned" not in kinds(analyst)
    assert tasks(colleague) == {"items": [], "total": 0, "urgent": 0}


def test_received_documents_wait_until_they_are_reviewed(analyst: TestClient, taken: str) -> None:
    item = tasks(analyst)["items"][0]
    assert item["reasons"] == [{"kind": "documents", "count": 5, "text": None}]
    assert (item["group"], item["stage_name"]) == ("later", "Первичный отбор")
    assert item["organization_name"] is not None
    assert item["stage_started_at"] < item["due_at"]
    assert tasks(analyst, "en")["items"][0]["stage_name"] != "Первичный отбор"

    accept_all(analyst, taken)

    assert tasks(analyst)["total"] == 0


@pytest.mark.parametrize("action", ["comment", "conclusion", "stage", "documents"])
def test_an_answer_waits_until_the_analyst_acts(
    applicant: TestClient, analyst: TestClient, taken: str, action: str
) -> None:
    if action != "documents":
        accept_all(analyst, taken)
    request_id = ask(analyst, taken)
    assert tasks(analyst)["total"] == 0
    applicant.post(
        url(taken, f"/info-requests/{request_id}/respond"),
        json={"response_message": "Поставка в марте"},
        headers=CLIENT,
    )
    assert kinds(analyst)[0] == "answer"
    assert analyst.get(url(taken)).status_code == 200
    assert kinds(analyst)[0] == "answer"

    if action == "comment":
        analyst.post(url(taken, "/comments"), json={"body": "Срок подходит"}, headers=CLIENT)
    elif action == "conclusion":
        conclude(analyst, taken)
    elif action == "stage":
        to_last_review_stage(analyst, taken)
    else:
        accept_all(analyst, taken)

    assert "answer" not in kinds(analyst)


@pytest.mark.parametrize(
    ("due_at", "group", "urgent"),
    [
        (datetime(2027, 3, 1, 17, 59, 59, tzinfo=UTC), "overdue", 1),
        (datetime(2027, 3, 2, 17, 59, 59, tzinfo=UTC), "today", 1),
        (datetime(2027, 3, 4, 17, 59, 59, tzinfo=UTC), "week", 0),
    ],
)
def test_a_close_stage_term_sets_the_group(
    analyst: TestClient,
    taken: str,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
    due_at: datetime,
    group: str,
    urgent: int,
) -> None:
    accept_all(analyst, taken)
    set_due(db_session, taken, due_at)
    monkeypatch.setattr(
        "app.modules.applications.tasks.clock.utc_now",
        lambda: datetime(2027, 3, 2, 4, tzinfo=UTC),
    )
    owner = db_session.scalars(select(User).where(User.role == "analyst")).one()

    found = personal_tasks(db_session, UserRead.model_validate(owner), "ru")

    assert found.items[0].reasons == [TaskReason(kind=TaskKind.STAGE)]
    assert (found.items[0].group, found.urgent) == (group, urgent)


def test_a_return_from_the_committee_is_a_task(
    analyst: TestClient, board: TestClient, taken: str, db_session: Session
) -> None:
    conclude(analyst, taken, **PROPOSAL)
    assert to_committee(analyst, taken).status_code == 200
    assert tasks(analyst)["total"] == 0

    returned = board.post(
        url(taken, "/return"), json={"reason": "Уточните расчёт выручки по годам"}, headers=CLIENT
    )
    assert returned.status_code == 200
    set_due(db_session, taken, clock.utc_now() + timedelta(days=30))
    assert kinds(analyst) == ["rework"]

    assert to_committee(analyst, taken).status_code == 200
    assert tasks(analyst)["total"] == 0


def test_the_number_of_queries_does_not_grow(
    analyst: TestClient, taken: str, db_session: Session
) -> None:
    statements: list[str] = []

    def count(*args: Any) -> None:
        statements.append(str(args[2]))

    source = db_session.get(Application, UUID(taken))
    assert source is not None
    event.listen(Engine, "before_cursor_execute", count)
    try:
        assert tasks(analyst)["total"] == 1
        few = len(statements)
        for _ in range(12):
            copy = Application(
                fund_profile_id=source.fund_profile_id,
                organization_id=source.organization_id,
                created_by_id=source.created_by_id,
                assigned_analyst_id=source.assigned_analyst_id,
                review_route=source.review_route,
                title="Проект",
                status="in_review",
            )
            db_session.add(copy)
            db_session.flush()
            db_session.add(
                ReviewStage(
                    application_id=copy.id,
                    position=1,
                    stage_code="screening",
                    started_at=clock.utc_now(),
                    due_at=clock.utc_now() - timedelta(days=1),
                )
            )
        db_session.commit()
        statements.clear()
        body = tasks(analyst)
    finally:
        event.remove(Engine, "before_cursor_execute", count)

    assert (body["total"], body["urgent"]) == (13, 12)
    assert body["items"][-1]["application_id"] == taken
    assert len(statements) == few


def test_only_analysts_have_a_task_list(
    applicant: TestClient, board: TestClient, staff_login: StaffLogin
) -> None:
    admin = staff_login("admin", "admin@example.test")

    assert [user.get("/api/v1/tasks").status_code for user in (applicant, board, admin)] == [
        403
    ] * 3
