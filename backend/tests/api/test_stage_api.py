from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.applications.prescreening import check_deadlines
from app.modules.applications.stages import current_stage
from app.modules.audit.models import AuditLog
from app.modules.users.models import Notification, NotificationType, User
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.document_helpers import accept_all
from tests.api.test_review_api import conclude, to_committee, url

NOTE = "Нужны подписанные договоры с поставщиками"
ENGLISH = {**CLIENT, "Accept-Language": "en"}


def version(client: TestClient, application_id: str) -> int:
    response = client.get(url(application_id, ""), headers=CLIENT)
    assert response.status_code == 200
    value = response.json()["version"]
    assert isinstance(value, int)
    return value


def advance(client: TestClient, application_id: str, note: str | None = None) -> Any:
    payload = {"version": version(client, application_id), "note": note}
    return client.post(url(application_id, "/stages/advance"), json=payload, headers=ENGLISH)


def go_back(client: TestClient, application_id: str, note: str) -> Any:
    payload = {"version": version(client, application_id), "note": note}
    return client.post(url(application_id, "/stages/return"), json=payload, headers=ENGLISH)


def audit_actions(session: Session, application_id: str) -> list[str]:
    session.expire_all()
    rows = session.scalars(
        select(AuditLog.action)
        .where(AuditLog.entity_id == application_id, AuditLog.action.like("stage.%"))
        .order_by(AuditLog.created_at)
    )
    return list(rows)


def notified(session: Session, application_id: str, kind: NotificationType) -> list[UUID]:
    session.expire_all()
    rows = session.scalars(
        select(Notification.user_id).where(
            Notification.application_id == UUID(application_id), Notification.type == kind
        )
    )
    return list(rows)


def stage_due(session: Session, application_id: str) -> datetime:
    session.expire_all()
    stage = current_stage(session, UUID(application_id))
    assert stage is not None
    return stage.due_at


def user_id(session: Session, email: str) -> UUID:
    found = session.scalars(select(User.id).where(User.email == email)).first()
    assert found is not None
    return found


def test_the_applicant_sees_the_stage_name_without_terms(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)

    own = applicant.get(url(application_id, ""), headers=ENGLISH).json()["current_stage"]
    staff = analyst.get(url(application_id, ""), headers=ENGLISH).json()["current_stage"]

    assert own == {
        "code": None,
        "name": "Screening",
        "position": 1,
        "total": 4,
        "steps": ["Screening", "Concept", "Appraisal", "Committee"],
        "started_at": None,
        "due_at": None,
        "is_overdue": None,
        "is_paused": None,
    }
    assert staff["code"] == "screening"
    assert staff["started_at"] is not None
    assert staff["due_at"] is not None
    assert staff["is_overdue"] is False
    assert staff["is_paused"] is False
    forbidden = applicant.get(url(application_id, "/stages"), headers=CLIENT)
    assert forbidden.status_code == 403
    listed = applicant.get("/api/v1/applications", headers=ENGLISH).json()["items"]
    assert [item["current_stage"]["due_at"] for item in listed] == [None]


def test_every_staff_role_reads_the_stages(
    applicant: TestClient, analyst: TestClient, staff_login: StaffLogin, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    board = staff_login("board", "board@example.test")
    admin = staff_login("admin", "admin@example.test")

    current = {"version": version(analyst, application_id)}
    for outsider in (board, admin):
        moved = outsider.post(url(application_id, "/stages/advance"), json=current, headers=CLIENT)
        assert moved.status_code == 403
    assert board.get(url(application_id, "/stages"), headers=CLIENT).status_code == 404
    conclude(analyst, application_id)
    assert to_committee(analyst, application_id).status_code == 200

    for client in (analyst, board, admin):
        response = client.get(url(application_id, "/stages"), headers=ENGLISH)
        assert response.status_code == 200
        body = response.json()
        assert [stage["code"] for stage in body["route"]] == [
            "screening",
            "concept",
            "appraisal",
            "committee",
        ]
        assert [item["code"] for item in body["items"]] == [
            "screening",
            "concept",
            "appraisal",
            "committee",
        ]
        assert body["current"]["name"] == "Committee"


def test_the_analyst_moves_the_stage_forward_and_back(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)

    stale = analyst.post(
        url(application_id, "/stages/advance"), json={"version": 0}, headers=ENGLISH
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "application.version_conflict"

    moved = advance(analyst, application_id)
    assert moved.status_code == 200
    assert moved.json()["current_stage"]["name"] == "Concept"
    assert moved.json()["assigned_analyst_id"] == str(user_id(db_session, "analyst@example.test"))

    short = go_back(analyst, application_id, "мало")
    assert short.status_code == 409
    assert short.json()["error"]["code"] == "application.stage_invalid"

    returned = go_back(analyst, application_id, NOTE)
    assert returned.status_code == 200
    assert returned.json()["current_stage"]["position"] == 1

    stages = analyst.get(url(application_id, "/stages"), headers=CLIENT).json()["items"]
    assert [(item["code"], item["outcome"]) for item in stages] == [
        ("screening", "passed"),
        ("concept", "returned"),
        ("screening", None),
    ]
    assert stages[1]["note"] == NOTE
    assert audit_actions(db_session, application_id) == ["stage.advanced", "stage.returned"]


def test_the_pipeline_cards_carry_the_stage(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)

    pipeline = analyst.get("/api/v1/applications/pipeline", headers=ENGLISH).json()
    cards = [item for column in pipeline["columns"] for item in column["items"]]

    assert [card["current_stage"]["code"] for card in cards if card["id"] == application_id] == [
        "screening"
    ]


def test_two_deadline_checks_send_one_stage_notice(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    assert analyst.post(url(application_id, "/assign"), headers=CLIENT).status_code == 200
    due = stage_due(db_session, application_id)
    analyst_user = user_id(db_session, "analyst@example.test")

    check_deadlines(db_session, due - timedelta(hours=1))
    check_deadlines(db_session, due - timedelta(minutes=30))
    soon = notified(db_session, application_id, NotificationType.STAGE_DUE_SOON)

    check_deadlines(db_session, due + timedelta(hours=1))
    check_deadlines(db_session, due + timedelta(days=1))
    overdue = notified(db_session, application_id, NotificationType.STAGE_OVERDUE)

    assert soon == [analyst_user]
    assert overdue == [analyst_user]


@pytest.mark.usefixtures("board")
def test_a_committee_stage_notifies_the_board(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    conclude(analyst, application_id)
    assert to_committee(analyst, application_id).status_code == 200

    check_deadlines(db_session, stage_due(db_session, application_id) + timedelta(hours=1))

    assert notified(db_session, application_id, NotificationType.STAGE_OVERDUE) == [
        user_id(db_session, "board@example.test")
    ]


def test_a_paused_stage_is_not_overdue(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    asked = analyst.post(
        url(application_id, "/info-requests"), json={"message": NOTE}, headers=CLIENT
    )
    assert asked.status_code == 201
    due = stage_due(db_session, application_id)

    check_deadlines(db_session, due + timedelta(days=30))

    total = db_session.scalar(
        select(func.count())
        .select_from(Notification)
        .where(
            Notification.application_id == UUID(application_id),
            Notification.type.in_(
                [NotificationType.STAGE_DUE_SOON, NotificationType.STAGE_OVERDUE]
            ),
        )
    )
    assert total == 0
    stage = analyst.get(url(application_id, "/stages"), headers=CLIENT).json()["current"]
    assert stage["is_paused"] is True
    assert stage["is_overdue"] is False


def test_the_committee_waits_for_the_last_review_stage(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    conclude(analyst, application_id)
    accept_all(analyst, application_id)

    early = analyst.post(url(application_id, "/send-to-committee"), headers=CLIENT)

    assert early.status_code == 422
    assert [detail["field"] for detail in early.json()["error"]["details"]] == ["review_stages"]
    assert to_committee(analyst, application_id).json()["status"] == "committee"
