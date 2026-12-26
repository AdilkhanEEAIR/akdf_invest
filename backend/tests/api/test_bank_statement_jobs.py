from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.demo.xlsx import Cell, Sheet, build_xlsx
from app.modules.ai.models import LLMCall
from tests.api.document_helpers import upload
from tests.api.test_ai_analysis_jobs import analyses, prepared, run_jobs, submit

HEADER: list[Cell] = [
    "Дата операции",
    "Контрагент",
    "Назначение платежа",
    "Дебет",
    "Кредит",
    "Остаток",
]


def statement(rows: list[list[Cell]]) -> bytes:
    return build_xlsx([Sheet("Выписка", [["Валюта: USD"], HEADER, *rows])])


def attach(client: TestClient, application_id: str, content: bytes) -> None:
    response = upload(
        client, application_id, kind="bank_statements", filename="statement.xlsx", content=content
    )
    assert response.status_code == 201


def test_a_statement_is_read_after_submission_without_showing_people_to_the_model(
    app: FastAPI, applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    application_id = prepared(applicant, db_session)
    rows: list[list[Cell]] = [
        ["12.01.2026", "ОсОО «Покупатель»", "Оплата по договору", None, 9000, 9000],
        ["28.02.2026", "Аренда", "Аренда цеха", 2500, None, 6500],
    ]
    attach(applicant, application_id, statement(rows))
    run_jobs(app.state.worker)
    assert analyses(db_session, "bank_statement") == []

    submit(applicant, application_id)
    run_jobs(app.state.worker)

    items = analyst.get(f"/api/v1/applications/{application_id}/ai-analysis").json()["items"]
    [result] = [item["result"] for item in items if item["kind"] == "bank_statement"]
    assert (result["credit"], result["debit"], result["empty_months"]) == (9000, 2500, 1)
    assert result["reconciliation"] == "match"
    assert result["top_payer"]["name"] == "ОсОО «Покупатель»"
    calls = db_session.query(LLMCall).filter(LLMCall.task == "statement_columns").count()
    assert calls == 1


def test_a_statement_without_a_table_costs_no_model_call(
    app: FastAPI, applicant: TestClient, db_session: Session
) -> None:
    application_id = prepared(applicant, db_session)
    attach(applicant, application_id, build_xlsx([Sheet("A", [["Письмо банка"]])]))
    submit(applicant, application_id)
    run_jobs(app.state.worker)

    [analysis] = analyses(db_session, "bank_statement")
    assert analysis.result is not None
    assert (analysis.result["problem"], analysis.provider) == ("no_table", None)
    assert db_session.query(LLMCall).filter(LLMCall.task == "statement_columns").count() == 0
