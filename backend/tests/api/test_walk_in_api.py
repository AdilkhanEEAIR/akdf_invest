from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.auth.models import CompanyInvite
from app.modules.documents.models import DocumentRequirement
from tests.api.application_helpers import attach_documents, fields
from tests.api.auth_helpers import CLIENT, FOUNDERS, PASSWORD, register, registration
from tests.api.conftest import StaffLogin
from tests.api.document_helpers import upload
from tests.api.test_review_api import url

WALK_IN = "/api/v1/applications/walk-in"
CHECK = "/api/v1/auth/invites/check"
ACCEPT = "/api/v1/auth/invites/accept"


def enter(client: TestClient, inn: str = "44444444444444", **changes: object) -> Any:
    company = {**registration(inn=inn)["organization"], "founders": FOUNDERS, **changes}
    return client.post(WALK_IN, json={"organization": company}, headers=CLIENT)


@pytest.fixture
def entered(analyst: TestClient, db_session: Session) -> str:
    application_id: str = enter(analyst).json()["id"]
    saved = analyst.patch(url(application_id), json=fields(db_session), headers=CLIENT)
    assert saved.status_code == 200, saved.text
    attach_documents(analyst, application_id)
    return application_id


def submit(client: TestClient, application_id: str) -> Any:
    return client.post(
        url(application_id, "/submit"), json={"consent_accepted": False}, headers=CLIENT
    )


def invite(client: TestClient, application_id: str) -> str:
    created = client.post(url(application_id, "/invite"), headers=CLIENT)
    assert created.status_code == 201
    token: str = created.json()["invite_url"].split("token=")[1]
    return token


def account(token: str, email: str = "newcomer@example.test") -> dict[str, str]:
    return {"token": token, "email": email, "password": PASSWORD, "full_name": "Асанов Эмиль"}


def test_an_analyst_enters_an_application_and_needs_the_paper_consent(
    analyst: TestClient, entered: str
) -> None:
    refused = submit(analyst, entered)
    consent = upload(analyst, entered, kind="paper_consent")
    passed = submit(analyst, entered)
    history = analyst.get(url(entered, "/history")).json()["items"]
    late = upload(analyst, entered)

    assert refused.status_code == 422
    assert [item["field"] for item in refused.json()["error"]["details"]] == [
        "documents.paper_consent"
    ]
    assert consent.status_code == 201
    assert passed.status_code == 200
    assert passed.json()["source"] == "walk_in"
    assert passed.json()["company_snapshot"]["founders"] == FOUNDERS
    assert history[0]["actor_role"] == "analyst"
    assert late.json()["error"]["code"] == "application.not_editable"


def test_an_online_application_does_not_ask_for_paper(
    applicant: TestClient, analyst: TestClient
) -> None:
    own = applicant.post("/api/v1/applications", headers=CLIENT).json()
    items = applicant.get(url(own["id"], "/document-items")).json()["items"]

    assert own["source"] == "online"
    assert "paper_consent" not in {item["requirement"]["code"] for item in items}
    assert analyst.get(url(own["id"])).status_code == 404
    assert analyst.patch(url(own["id"]), json={"version": 1}, headers=CLIENT).status_code == 404
    assert enter(applicant).status_code == 403


def test_the_company_is_reused_only_without_an_account(
    analyst: TestClient, client: TestClient
) -> None:
    register(client)
    first = enter(analyst).json()
    second = enter(analyst, legal_name="ОсОО «Другое имя»").json()
    changed = analyst.patch(
        url(second["id"], "/company"), json={"employees_count": 31}, headers=CLIENT
    )
    taken = enter(analyst, inn="01234567890123")

    assert first["organization_id"] == second["organization_id"]
    assert changed.json()["employees_count"] == 31
    assert changed.json()["legal_name"] != "ОсОО «Другое имя»"
    assert taken.json()["error"]["code"] == "application.company_has_account"


def test_the_link_connects_the_company_once(
    app: FastAPI, analyst: TestClient, entered: str, db_session: Session
) -> None:
    old = invite(analyst, entered)
    token = invite(analyst, entered)
    with TestClient(app, base_url="https://testserver") as newcomer:
        stale = newcomer.post(CHECK, json={"token": old}, headers=CLIENT)
        known = newcomer.post(CHECK, json={"token": token}, headers=CLIENT)
        opened = newcomer.post(ACCEPT, json=account(token), headers=CLIENT)
        listed = newcomer.get("/api/v1/applications").json()["items"]
        again = newcomer.post(ACCEPT, json=account(token, "other@example.test"), headers=CLIENT)

    stored = db_session.scalars(select(CompanyInvite.token_hash)).all()
    assert stale.json()["error"]["code"] == "auth.token_invalid"
    assert known.json()["organization_name"] == "ОсОО «Ала-Тоо Агро»"
    assert opened.status_code == 201
    assert [item["id"] for item in listed] == [entered]
    assert again.json()["error"]["code"] == "auth.token_invalid"
    assert token not in stored
    assert (
        analyst.post(url(entered, "/invite"), headers=CLIENT).json()["error"]["code"]
        == "application.company_has_account"
    )


def test_the_consent_requirement_cannot_be_switched_off(
    staff_login: StaffLogin, db_session: Session
) -> None:
    consent = db_session.scalars(
        select(DocumentRequirement).where(DocumentRequirement.code == "paper_consent")
    ).one()

    refused = staff_login("admin", "admin@example.test").patch(
        f"/api/v1/admin/references/document-requirements/{consent.id}",
        json={"is_active": False},
        headers=CLIENT,
    )

    assert refused.status_code == 422
