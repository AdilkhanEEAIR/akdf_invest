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
from tests.api.application_helpers import create, fields
from tests.api.auth_helpers import CLIENT
from tests.api.document_helpers import broken_xlsx, upload
from tests.api.test_ai_analysis_jobs import PLAN, analyses, submit
from tests.api.test_text_extraction import run_jobs
from tests.pdf_factory import text_pdf
from tests.workbook_factory import rows_workbook

MODEL = rows_workbook(["Year", 2027, 2028, 2029], ["Net flow", -100, 60, 70])
ROWS = (
    '{"step": "year", "periods": {"sheet": "Model", "range": "B1:D1"}, "revenue": null,'
    ' "operating_costs": null, "capital_costs": null, "net_profit": null,'
    ' "net_cash_flow": {"sheet": "Model", "range": "B2:D2", "multiplier": 1000}}'
)


@pytest.fixture
def order(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    asked: list[str] = []
    complete = StubAdapter.complete

    def answering(
        self: StubAdapter,
        model: ModelConfig,
        request: LLMRequest,
        schema: dict[str, object],
        /,
    ) -> ProviderResponse:
        asked.append(request.task.value)
        if request.task == LLMTask.MODEL_ROWS:
            return ProviderResponse(text=ROWS)
        return complete(self, model, request, schema)

    monkeypatch.setattr(StubAdapter, "complete", answering)
    return asked


def sent(
    client: TestClient,
    session: Session,
    model: bytes = MODEL,
    filename: str = "model.xlsx",
) -> str:
    application_id = create(client)
    client.patch(f"/api/v1/applications/{application_id}", json=fields(session), headers=CLIENT)
    upload(client, application_id, content=PLAN)
    upload(client, application_id, "financial_model", filename, model)
    submit(client, application_id)
    return application_id


def test_the_model_is_counted_after_the_main_analyses(
    app: FastAPI, applicant: TestClient, db_session: Session, order: list[str]
) -> None:
    application_id = sent(applicant, db_session)
    run_jobs(app)

    [analysis] = analyses(db_session, "financial_model")
    job = db_session.scalars(select(Job).where(Job.kind == "ai.read_model")).one()
    result: dict[str, Any] = analysis.result or {}
    assert analysis.status == "succeeded"
    assert (result["base"]["irr_percent"], result["below_minimum"]) == (18.88, False)
    assert result["rows"][-1]["values"] == [-100_000, 60_000, 70_000]
    assert job.dedupe_key == f"ai.financial_model:{application_id}:{analysis.input_hash}"
    assert order.index("model_rows") == len(order) - 1
    assert "summary" in order


def test_a_model_in_pdf_is_not_counted(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    sent(applicant, db_session, text_pdf(["Model"]), "model.pdf")
    run_jobs(app)

    assert analyses(db_session, "financial_model") == []


def test_a_broken_file_fails_without_asking_the_model(
    app: FastAPI, applicant: TestClient, db_session: Session, order: list[str]
) -> None:
    sent(applicant, db_session, broken_xlsx())
    run_jobs(app)

    [analysis] = analyses(db_session, "financial_model")
    job = db_session.scalars(select(Job).where(Job.kind == "ai.read_model")).one()
    assert (analysis.status, analysis.error_code) == ("failed", "ai.file_unreadable")
    assert (job.status, job.attempts) == ("failed", 1)
    assert "model_rows" not in order


def test_a_new_file_starts_the_count_again(
    app: FastAPI, applicant: TestClient, db_session: Session, order: list[str]
) -> None:
    application_id = sent(applicant, db_session)
    application = db_session.scalars(select(Application)).one()
    application.status = "info_requested"
    db_session.commit()
    newer = rows_workbook(["Year", 2027, 2028, 2029], ["Net flow", -100, 10, 95])
    assert upload(applicant, application_id, "financial_model", "v2.xlsx", newer).status_code == 201

    run_jobs(app)

    old, new = sorted(analyses(db_session, "financial_model"), key=lambda item: item.is_current)
    assert (old.status, old.error_code) == ("failed", "ai.input_changed")
    assert (new.status, new.is_current) == ("succeeded", True)
    assert new.result is not None
    assert new.result["below_minimum"] is True
    assert order.count("model_rows") == 1
