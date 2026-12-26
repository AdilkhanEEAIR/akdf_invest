import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.audit.models import AuditLog
from app.modules.audit.public import SYSTEM, AuditEvent, record
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT, PASSWORD
from tests.api.test_review_api import APPROVAL, conclude, to_committee, url


def actions(session: Session) -> list[str]:
    session.expire_all()
    return [row.action for row in session.scalars(select(AuditLog).order_by(AuditLog.created_at))]


def test_logins_are_recorded_with_the_request_id(
    analyst: TestClient, client: TestClient, db_session: Session
) -> None:
    failed = client.post(
        "/api/v1/auth/login",
        json={"email": "analyst@example.test", "password": "wrong-password-1"},
        headers=CLIENT,
    )
    unknown = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.test", "password": PASSWORD},
        headers=CLIENT,
    )
    logout = analyst.post("/api/v1/auth/logout", headers=CLIENT)

    assert (failed.status_code, unknown.status_code, logout.status_code) == (401, 401, 204)
    rows = list(db_session.scalars(select(AuditLog).order_by(AuditLog.created_at)))
    assert [row.action for row in rows] == [
        "auth.login",
        "auth.login_failed",
        "auth.login_failed",
        "auth.logout",
    ]
    assert rows[1].request_id == failed.headers["X-Request-ID"]
    assert (rows[1].actor_role, rows[1].actor_id is not None) == ("analyst", True)
    assert (rows[2].actor_role, rows[2].actor_id, rows[2].entity_id) == ("guest", None, None)
    assert rows[0].ip_address == "testclient"
    assert all("password" not in row.details for row in rows)


def test_the_review_trail_is_recorded(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    analyst.post(url(application_id, "/assign"), headers=CLIENT)
    conclude(analyst, application_id)
    to_committee(analyst, application_id)
    decision = board.post(url(application_id, "/decision"), json=APPROVAL, headers=CLIENT)

    trail = [
        action
        for action in actions(db_session)
        if not action.startswith("auth.")
        and action not in {"document.uploaded", "organization.updated"}
    ]
    assert trail == [
        "application.created",
        "application.status_changed",
        "application.submitted",
        "application.status_changed",
        "application.status_changed",
        "application.assigned",
        "conclusion.saved",
        "stage.advanced",
        "stage.advanced",
        *["document_item.accepted"] * 5,
        "application.status_changed",
        "application.status_changed",
        "decision.made",
    ]
    made = db_session.scalars(select(AuditLog).where(AuditLog.action == "decision.made")).one()
    assert made.request_id == decision.headers["X-Request-ID"]
    assert (made.actor_role, made.entity_type, made.entity_id) == (
        "board",
        "application",
        application_id,
    )
    assert made.details == {"outcome": "approved"}
    changes = db_session.scalars(
        select(AuditLog).where(AuditLog.action == "application.status_changed")
    ).all()
    assert [row.details["transition"] for row in changes] == ["T01", "T02", "T03", "T06", "T07"]
    assert [row.actor_role for row in changes][1:3] == ["system", "system"]


def test_documents_and_the_company_profile_are_recorded(
    applicant: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    documents = applicant.get(url(application_id, "/documents")).json()["items"]
    applicant.get(f"/api/v1/documents/{documents[0]['id']}/download")
    applicant.patch("/api/v1/organizations/me", json={"employees_count": 30}, headers=CLIENT)

    names = actions(db_session)
    assert names.count("document.uploaded") == 5
    assert "document.downloaded" in names
    updated = db_session.scalars(
        select(AuditLog)
        .where(AuditLog.action == "organization.updated")
        .order_by(AuditLog.created_at.desc())
    ).first()
    assert updated is not None
    assert updated.details == {"fields": ["employees_count"]}


def test_secrets_never_reach_the_details(db_session: Session) -> None:
    with pytest.raises(ValueError, match="password"):
        record(db_session, SYSTEM, AuditEvent("user.created", "user", None, {"password": "x"}))
