from datetime import date, timedelta
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.portfolio.models import PortfolioProject, ProjectStatus
from app.modules.portfolio.monitoring import check_reports, quarter_code, quarter_end, quarter_index
from tests.api.auth_helpers import CLIENT
from tests.api.document_helpers import PDF_BYTES
from tests.api.test_obligations_api import project

__all__ = ["project"]

BASE = "/api/v1/portfolio"


@pytest.fixture
def index(db_session: Session, project: str) -> int:
    current = quarter_index(clock.utc_now().date())
    item = db_session.get_one(PortfolioProject, UUID(project))
    item.investment_date = quarter_end(current - 3)
    db_session.commit()
    check_reports(db_session)
    return current


def listed(client: TestClient, project: str) -> list[dict[str, Any]]:
    response = client.get(f"{BASE}/projects/{project}/reports")
    assert response.status_code == 200, response.text
    items: list[dict[str, Any]] = response.json()["items"]
    return items


def send(client: TestClient, report: str, *, attach: bool = False, **fields: Any) -> Any:
    figures = {"revenue": 120000, "net_profit": -5000, "jobs": 18, **fields}
    files = {"file": ("report.pdf", PDF_BYTES, "application/pdf")} if attach else None
    return client.post(f"{BASE}/reports/{report}/submit", data=figures, files=files, headers=CLIENT)


def review(client: TestClient, report: str, *, accept: bool, note: str | None = None) -> Any:
    body = {"accept": accept, "note": note}
    return client.post(f"{BASE}/reports/{report}/review", json=body, headers=CLIENT)


def test_quarters_are_counted_across_years() -> None:
    first = quarter_index(date(2025, 11, 5))

    assert [quarter_code(first), quarter_code(first + 1)] == ["2025-Q4", "2026-Q1"]
    assert quarter_end(first) == date(2025, 12, 31)
    assert quarter_end(first + 1) == date(2026, 3, 31)


def test_reports_start_with_the_investment_quarter(
    applicant: TestClient, analyst: TestClient, db_session: Session, project: str, index: int
) -> None:
    items = listed(applicant, project)

    assert [item["period"] for item in items] == [quarter_code(index - k) for k in (1, 2, 3)]
    assert items[0]["due_on"] == (quarter_end(index - 1) + timedelta(days=30)).isoformat()
    assert items[-1]["overdue"] is True
    assert check_reports(db_session) == {"created": 0, "overdue": 0}
    late = sum(item["overdue"] for item in items)
    assert analyst.get(f"{BASE}/projects/{project}").json()["overdue_reports"] == late
    own = applicant.get(f"{BASE}/my-projects").json()["items"][0]
    assert (own["waiting_reports"], own["overdue_reports"]) == (3, late)
    db_session.query(PortfolioProject).one().status = ProjectStatus.EXITED
    db_session.commit()
    assert check_reports(db_session) == {"created": 0, "overdue": 0}


def test_an_accepted_report_writes_facts_and_keeps_the_plan(
    applicant: TestClient, analyst: TestClient, project: str, index: int
) -> None:
    period = quarter_code(index - 1)
    plan = {"period": period, "metric": "net_profit", "plan_value": 20000, "fact_value": None}
    analyst.put(f"{BASE}/projects/{project}/metrics", json={"items": [plan]}, headers=CLIENT)
    report = listed(applicant, project)[0]["id"]

    assert send(applicant, report, jobs=-1).status_code == 422
    sent = send(applicant, report, attach=True, comment="Сезон был слабым").json()
    assert (sent["status"], sent["net_profit"]) == ("submitted", -5000)
    assert sent["file"]["filename"] == "report.pdf"
    assert send(applicant, report).status_code == 409
    assert review(applicant, report, accept=True).status_code == 403
    assert review(analyst, report, accept=True).json()["status"] == "accepted"
    assert review(analyst, report, accept=True).status_code == 409

    metrics = analyst.get(f"{BASE}/projects/{project}").json()["metrics"]
    found = {row["metric"]: (row["plan_value"], row["fact_value"]) for row in metrics}
    assert found == {"revenue": (None, 120000), "net_profit": (20000, -5000), "jobs": (None, 18)}


def test_a_returned_report_is_sent_again(
    applicant: TestClient, analyst: TestClient, project: str, index: int
) -> None:
    report = listed(applicant, project)[0]["id"]
    send(applicant, report)

    assert review(analyst, report, accept=False).status_code == 422
    returned = review(analyst, report, accept=False, note="Выручка без НДС").json()
    assert (returned["status"], returned["note"]) == ("returned", "Выручка без НДС")
    assert analyst.get(f"{BASE}/projects/{project}").json()["metrics"] == []
    again = send(applicant, report, revenue=100000).json()
    assert (again["status"], again["note"], again["revenue"]) == ("submitted", None, 100000)
    news = {item["type"] for item in applicant.get("/api/v1/notifications").json()["items"]}
    assert {"project_report.due", "project_report.overdue", "project_report.returned"} <= news
    assert index > 0
