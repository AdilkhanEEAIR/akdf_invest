from datetime import timedelta
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.workdays import local_date
from app.modules.applications.models import ContactEntry
from app.modules.audit.models import AuditLog
from tests.api.application_helpers import create, submitted
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.document_helpers import accept_all
from tests.api.test_info_requests_api import ask
from tests.api.test_review_api import conclude, to_committee, url
from tests.api.test_tasks_api import set_due, tasks

STEP = "Получить договор поставки"


def day(offset: int) -> str:
    return (local_date(clock.utc_now(), 6) + timedelta(days=offset)).isoformat()


def body(**changes: Any) -> dict[str, Any]:
    return {
        "kind": "call",
        "happened_at": (clock.utc_now() - timedelta(hours=1)).isoformat(),
        "participants": "Директор",
        "summary": "Уточнили срок поставки линии.",
    } | changes


def log(client: TestClient, application_id: str, **changes: Any) -> Any:
    return client.post(url(application_id, "/contacts"), json=body(**changes), headers=CLIENT)


def edit(client: TestClient, contact_id: str, **changes: Any) -> Any:
    return client.patch(f"/api/v1/contacts/{contact_id}", json=changes, headers=CLIENT)


def finish(client: TestClient, contact_id: str) -> Any:
    return client.post(f"/api/v1/contacts/{contact_id}/step-done", headers=CLIENT)


@pytest.fixture
def quiet(applicant: TestClient, analyst: TestClient, db_session: Session) -> str:
    application_id = submitted(applicant, db_session)
    analyst.post(url(application_id, "/assign"), headers=CLIENT)
    accept_all(analyst, application_id)
    set_due(db_session, application_id, clock.utc_now() + timedelta(days=30))
    return application_id


def test_every_analyst_reads_the_log_and_the_latest_comes_first(
    applicant: TestClient, analyst: TestClient, staff_login: StaffLogin, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    early = (clock.utc_now() - timedelta(days=3)).isoformat()
    assert log(analyst, application_id).status_code == 201
    assert log(analyst, application_id, kind="visit", happened_at=early).status_code == 201

    colleague = staff_login("analyst", "second@example.test")
    items = colleague.get(url(application_id, "/contacts")).json()["items"]

    assert [item["kind"] for item in items] == ["call", "visit"]
    assert items[0]["author_name"] == "Сотрудник analyst"
    assert [item["can_edit"] for item in items] == [False, False]
    assert analyst.get(url(application_id)).json()["assigned_analyst_id"] == items[0]["author_id"]


def test_the_log_is_closed_for_everyone_else(
    applicant: TestClient,
    analyst: TestClient,
    board: TestClient,
    staff_login: StaffLogin,
    db_session: Session,
) -> None:
    application_id = submitted(applicant, db_session)
    contact_id = log(analyst, application_id, next_step=STEP, next_step_due=day(2)).json()["id"]
    admin = staff_login("admin", "admin@example.test")

    for user in (applicant, board, admin):
        assert user.get(url(application_id, "/contacts")).status_code == 403
        assert log(user, application_id).status_code == 403
        assert edit(user, contact_id, summary="Другое").status_code == 403
        assert finish(user, contact_id).status_code == 403
    assert log(analyst, create(applicant)).status_code == 404


@pytest.mark.parametrize(
    ("changes", "field", "code"),
    [
        ({"happened_at": "2099-01-01T10:00:00Z"}, "happened_at", "in_future"),
        ({"next_step": STEP}, "next_step_due", "required"),
        ({"next_step_due": "2099-01-01"}, "next_step", "required"),
        ({"next_step": STEP, "next_step_due": "2020-01-01"}, "next_step_due", "before_contact"),
    ],
)
def test_dates_and_steps_are_checked(
    applicant: TestClient,
    analyst: TestClient,
    db_session: Session,
    changes: dict[str, str],
    field: str,
    code: str,
) -> None:
    response = log(analyst, submitted(applicant, db_session), **changes)

    assert response.status_code == 422
    detail = response.json()["error"]["details"][0]
    assert (detail["field"], detail["code"]) == (field, code)


def test_only_the_author_edits_and_only_for_a_day(
    applicant: TestClient, analyst: TestClient, staff_login: StaffLogin, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    created = log(analyst, application_id, next_step=STEP, next_step_due=day(2)).json()
    colleague = staff_login("analyst", "second@example.test")
    assert (created["can_edit"], created["is_edited"]) == (True, False)
    assert edit(colleague, created["id"], summary="Чужая правка").status_code == 409

    changed = edit(analyst, created["id"], summary="Срок поставки: март", next_step=None)
    assert changed.status_code == 200
    assert (changed.json()["next_step"], changed.json()["next_step_due"]) == (None, None)
    assert changed.json()["is_edited"] is True
    assert finish(analyst, created["id"]).json()["error"]["code"] == "contact.not_editable"

    entry = db_session.get(ContactEntry, UUID(created["id"]))
    assert entry is not None
    entry.created_at = clock.utc_now() - timedelta(days=1, minutes=1)
    db_session.commit()
    late = edit(analyst, created["id"], summary="Поздняя правка")
    assert (late.status_code, late.json()["error"]["code"]) == (409, "contact.not_editable")


def test_the_next_step_is_a_task_until_it_is_done(
    analyst: TestClient, staff_login: StaffLogin, quiet: str
) -> None:
    assert tasks(analyst)["total"] == 0
    log(analyst, quiet, next_step="Позже", next_step_due=day(5))
    contact_id = log(analyst, quiet, next_step=STEP, next_step_due=day(0)).json()["id"]

    item = tasks(analyst)["items"][0]
    assert item["reasons"] == [{"kind": "contact", "count": 2, "text": STEP}]
    assert item["group"] == "today"
    colleague = staff_login("analyst", "second@example.test")
    assert tasks(colleague)["total"] == 0

    done = finish(colleague, contact_id)
    assert done.json()["step_done_at"] is not None
    assert finish(analyst, contact_id).json()["step_done_at"] == done.json()["step_done_at"]
    assert tasks(analyst)["items"][0]["reasons"][0]["text"] == "Позже"


def test_a_step_stays_in_tasks_during_a_request_and_on_the_committee(
    applicant: TestClient, analyst: TestClient, quiet: str
) -> None:
    log(analyst, quiet, next_step=STEP, next_step_due=day(3))
    request_id = ask(analyst, quiet)
    assert [reason["kind"] for reason in tasks(analyst)["items"][0]["reasons"]] == ["contact"]
    applicant.post(
        url(quiet, f"/info-requests/{request_id}/respond"),
        json={"response_message": "Поставка в марте"},
        headers=CLIENT,
    )
    assert tasks(analyst)["items"][0]["reasons"][0]["kind"] == "answer"
    log(analyst, quiet)
    conclude(analyst, quiet)
    assert to_committee(analyst, quiet).status_code == 200
    assert [reason["kind"] for reason in tasks(analyst)["items"][0]["reasons"]] == ["contact"]


def test_the_audit_log_has_no_text_of_the_entry(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    contact_id = log(analyst, application_id, next_step=STEP, next_step_due=day(2)).json()["id"]
    edit(analyst, contact_id, summary="Срок поставки: март")
    finish(analyst, contact_id)

    rows = db_session.scalars(
        select(AuditLog).where(AuditLog.entity_type == "contact").order_by(AuditLog.created_at)
    ).all()
    assert [row.action for row in rows] == [
        "contact.created",
        "contact.updated",
        "contact.step_done",
    ]
    assert rows[1].details["fields"] == ["summary"]
    assert STEP not in str([row.details for row in rows])
