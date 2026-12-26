from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.modules.audit.public import AuditLog
from app.modules.documents.models import DocumentItem
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.test_document_review_api import items
from tests.api.test_integrations_api import switch

REGISTRY, BUREAU = "company_registry", "credit_bureau"


@pytest.fixture
def application(applicant: TestClient, analyst: TestClient, db_session: Session) -> str:
    assert analyst
    return submitted(applicant, db_session)


def url(application: str) -> str:
    return f"/api/v1/applications/{application}/company-checks"


def ask(client: TestClient, application: str, system: str) -> Response:
    return client.post(url(application), json={"system": system}, headers=CLIENT)


def found(response: Response) -> dict[str, dict[str, Any]]:
    assert response.status_code == 200
    return {item["system"]: item for item in response.json()["items"]}


def test_the_registry_answer_is_marked_and_stays_the_same(
    analyst: TestClient, application: str, db_session: Session
) -> None:
    before = found(analyst.get(url(application)))
    assert (before[REGISTRY]["last"], before[REGISTRY]["can_request"]) == (None, True)

    first = found(ask(analyst, application, REGISTRY))[REGISTRY]["last"]
    second = found(ask(analyst, application, REGISTRY))[REGISTRY]["last"]

    assert first["simulated"] is True
    assert first["answer"] == second["answer"]
    logged = db_session.scalars(select(AuditLog).where(AuditLog.action == "integration.requested"))
    assert [row.details for row in logged] == [{"system": REGISTRY, "outcome": "ok"}] * 2


def test_the_bureau_is_asked_only_with_an_accepted_consent(
    analyst: TestClient, application: str, db_session: Session
) -> None:
    before = found(analyst.get(url(application)))[BUREAU]
    assert (before["needs_consent"], before["can_request"]) == (True, False)
    assert ask(analyst, application, BUREAU).json()["error"]["code"] == "integration.no_consent"

    consent = UUID(items(analyst, application)["credit_history_consent"]["id"])
    change = update(DocumentItem).where(DocumentItem.id == consent)
    db_session.execute(change.values(status="received"))
    db_session.commit()
    assert ask(analyst, application, BUREAU).status_code == 409
    db_session.execute(change.values(status="accepted"))
    db_session.commit()

    answer = found(ask(analyst, application, BUREAU))[BUREAU]["last"]["answer"]
    assert set(answer) == {"score", "active_loans", "has_overdue"}


def test_a_switched_off_system_keeps_the_old_answer(
    analyst: TestClient, admin: TestClient, application: str
) -> None:
    ask(analyst, application, REGISTRY)
    switch(admin, REGISTRY, enabled=False)

    refused = ask(analyst, application, REGISTRY)

    assert refused.json()["error"]["code"] == "integration.disabled"
    after = found(analyst.get(url(application)))[REGISTRY]
    assert (after["is_enabled"], after["can_request"]) == (False, False)
    assert after["last"] is not None


def test_others_neither_ask_nor_read(
    analyst: TestClient,
    applicant: TestClient,
    admin: TestClient,
    board: TestClient,
    application: str,
) -> None:
    for client in (applicant, admin):
        assert client.get(url(application)).status_code == 403
        assert ask(client, application, REGISTRY).status_code == 403
    assert ask(board, application, REGISTRY).status_code in {403, 404}
    assert ask(analyst, application, "accounting").status_code == 404
