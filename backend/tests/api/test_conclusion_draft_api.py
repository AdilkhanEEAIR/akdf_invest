import json
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.jobs.public import Job
from app.modules.ai.adapters.stub import StubAdapter
from app.modules.ai.types import LLMRequest, LLMTask, ModelConfig, ProviderResponse
from app.modules.applications.models import Application
from app.modules.audit.models import AuditLog
from tests.api.application_helpers import create, submitted
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.test_contacts_api import log
from tests.api.test_review_api import conclude, url
from tests.api.test_text_extraction import run_jobs

ANSWER: dict[str, Any] = {
    "summary": "Компания строит теплицы, все условия фонда выполнены. Свой вклад 60% проекта.",
    "strengths": ["Доля фонда 40%."],
    "risks": ["Цены на сырьё могут вырасти на 25%."],
    "conditions": ["Представить договор поставки."],
}


@pytest.fixture
def asked(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    requests: list[str] = []
    complete = StubAdapter.complete

    def answering(
        self: StubAdapter,
        model: ModelConfig,
        request: LLMRequest,
        schema: dict[str, object],
        /,
    ) -> ProviderResponse:
        if request.task != LLMTask.CONCLUSION_DRAFT:
            return complete(self, model, request, schema)
        requests.append(request.user)
        return ProviderResponse(text=json.dumps(ANSWER))

    monkeypatch.setattr(StubAdapter, "complete", answering)
    return requests


def ask(client: TestClient, application_id: str) -> Any:
    return client.post(url(application_id, "/conclusion-draft"), headers=CLIENT)


def read(client: TestClient, application_id: str) -> Any:
    return client.get(url(application_id, "/conclusion-draft")).json()


def test_the_draft_marks_numbers_without_a_source_and_missing_checks(
    app: FastAPI,
    applicant: TestClient,
    analyst: TestClient,
    db_session: Session,
    asked: list[str],
) -> None:
    application_id = submitted(applicant, db_session)
    run_jobs(app)
    log(analyst, application_id, summary="Секретная договорённость")
    assert read(analyst, application_id) == {"available": True, "draft": None}

    started = ask(analyst, application_id)
    assert started.status_code == 202
    assert ask(analyst, application_id).json() == started.json()
    assert read(analyst, application_id)["draft"]["status"] == "pending"
    run_jobs(app)

    draft = read(analyst, application_id)["draft"]
    assert (draft["status"], draft["is_stale"]) == ("succeeded", False)
    assert draft["content"]["summary"] == ANSWER["summary"]
    assert draft["content"]["unverified"] == [{"field": "risks", "text": "25%"}]
    assert draft["content"]["missing"] == [
        "comparison",
        "risk",
        "financial_model",
        "completeness",
    ]
    [request] = asked
    assert "Уровень риска:\nнет данных" in request
    assert "Секретная" not in request
    company = db_session.scalars(select(Application.company_snapshot)).one() or {}
    assert str(company["legal_name"]) not in request
    assert str(company["director_full_name"]) not in request
    job = db_session.scalars(select(Job).where(Job.kind == "ai.draft_conclusion")).one()
    assert job.priority == 50


def test_changed_data_makes_the_draft_stale(
    app: FastAPI,
    applicant: TestClient,
    analyst: TestClient,
    db_session: Session,
    asked: list[str],
) -> None:
    application_id = submitted(applicant, db_session)
    run_jobs(app)
    ask(analyst, application_id)
    run_jobs(app)
    assert read(analyst, application_id)["draft"]["is_stale"] is False
    application = db_session.scalars(select(Application)).one()
    application.new_jobs_count = 77
    db_session.commit()
    assert read(analyst, application_id)["draft"]["is_stale"] is True

    ask(analyst, application_id)
    run_jobs(app)
    assert read(analyst, application_id)["draft"]["is_stale"] is False
    assert len(asked) == 2


@pytest.mark.usefixtures("asked")
def test_only_the_analyst_sees_the_draft(
    app: FastAPI,
    applicant: TestClient,
    analyst: TestClient,
    board: TestClient,
    staff_login: StaffLogin,
    db_session: Session,
) -> None:
    application_id = submitted(applicant, db_session)
    ask(analyst, application_id)
    run_jobs(app)
    admin = staff_login("admin", "admin@example.test")

    for user in (applicant, board, admin):
        assert user.get(url(application_id, "/conclusion-draft")).status_code == 403
        assert ask(user, application_id).status_code == 403
    kinds = [
        item["kind"] for item in admin.get(url(application_id, "/ai-analysis")).json()["items"]
    ]
    assert "conclusion_draft" not in kinds
    run = analyst.post(
        url(application_id, "/ai-analysis/run"),
        json={"kinds": ["conclusion_draft"]},
        headers=CLIENT,
    )
    assert run.status_code == 422


def test_the_draft_needs_a_checked_application_in_review(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    assert ask(analyst, create(applicant)).status_code == 404
    application_id = submitted(applicant, db_session)
    application = db_session.scalars(
        select(Application).where(Application.number.is_not(None))
    ).one()
    application.status = "committee"
    db_session.commit()

    assert read(analyst, application_id)["available"] is False
    refused = ask(analyst, application_id)
    assert (refused.status_code, refused.json()["error"]["code"]) == (
        409,
        "application.invalid_transition",
    )


def test_the_audit_log_says_that_the_text_began_from_a_draft(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = submitted(applicant, db_session)
    assert conclude(analyst, application_id, from_draft=True).status_code == 200
    assert "from_draft" not in analyst.get(url(application_id, "/conclusion")).json()
    conclude(analyst, application_id)

    rows = db_session.scalars(
        select(AuditLog).where(AuditLog.action == "conclusion.saved").order_by(AuditLog.created_at)
    ).all()
    assert [row.details["from_draft"] for row in rows] == [True, False]
