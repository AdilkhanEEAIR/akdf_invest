from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.audit.models import AuditLog
from app.modules.portfolio.models import PortfolioProject
from tests.api.auth_helpers import CLIENT
from tests.api.test_portfolio_creation import approved


def project_id(session: Session) -> str:
    return str(session.scalars(select(PortfolioProject.id)).one())


def put_metrics(client: TestClient, project: str, fact: int) -> Any:
    return client.put(
        f"/api/v1/portfolio/projects/{project}/metrics",
        json={
            "items": [
                {
                    "period": "2027-Q1",
                    "metric": "revenue",
                    "plan_value": 100_000,
                    "fact_value": fact,
                },
                {"period": "2027-Q1", "metric": "jobs", "plan_value": 20, "fact_value": 21},
            ]
        },
        headers=CLIENT,
    )


def test_a_lagging_fact_raises_a_signal_that_goes_away(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    approved(applicant, analyst, board, db_session)
    project = project_id(db_session)

    lagging = put_metrics(analyst, project, 70_000).json()
    listed = board.get("/api/v1/portfolio/projects").json()
    recovered = put_metrics(analyst, project, 95_000).json()

    assert lagging["signals"] == [
        {
            "metric": "revenue",
            "period": "2027-Q1",
            "plan_value": 100_000,
            "fact_value": 70_000,
            "deviation_percent": -30.0,
        }
    ]
    assert lagging["signal_threshold_percent"] == 20
    assert len(lagging["metrics"]) == 2
    assert listed["total"] == 1
    assert listed["items"][0]["signals"][0]["metric"] == "revenue"
    assert listed["items"][0]["organization_name"] is not None
    assert recovered["signals"] == []
    assert put_metrics(board, project, 99_000).status_code == 403


def test_an_exit_freezes_the_project(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> None:
    approved(applicant, analyst, board, db_session)
    project = project_id(db_session)
    investment = analyst.get(f"/api/v1/portfolio/projects/{project}").json()["investment_date"]

    too_early = analyst.post(
        f"/api/v1/portfolio/projects/{project}/exit",
        json={"exited_at": "2000-01-01", "exit_note": "Ошибка даты"},
        headers=CLIENT,
    )
    exited = analyst.post(
        f"/api/v1/portfolio/projects/{project}/exit",
        json={"exited_at": investment, "exit_note": "Основатели выкупили долю фонда."},
        headers=CLIENT,
    )
    again = analyst.post(
        f"/api/v1/portfolio/projects/{project}/exit",
        json={"exited_at": investment, "exit_note": "Повтор"},
        headers=CLIENT,
    )

    assert too_early.status_code == 409
    assert exited.json()["status"] == "exited"
    assert again.status_code == 409
    assert put_metrics(analyst, project, 90_000).status_code == 409
    summary = board.get("/api/v1/portfolio/summary").json()
    assert (summary["projects_total"], summary["active"], summary["exited"]) == (1, 0, 1)
    actions = {row.action for row in db_session.scalars(select(AuditLog))}
    assert "portfolio.exited" in actions


def test_the_summary_and_the_public_view(
    applicant: TestClient,
    analyst: TestClient,
    board: TestClient,
    client: TestClient,
    db_session: Session,
) -> None:
    approved(applicant, analyst, board, db_session)
    project = project_id(db_session)
    put_metrics(analyst, project, 70_000)

    summary = board.get("/api/v1/portfolio/summary").json()
    public = client.get("/api/v1/public/portfolio")

    assert summary["projects_total"] == 1
    assert summary["invested_amount"] == 400_000
    assert summary["fact_jobs"] == 21
    assert summary["by_sector"][0]["projects"] == 1
    assert summary["with_signals"][0]["signals"] == 1
    body = public.json()
    assert public.status_code == 200
    assert set(body) == {
        "projects_total",
        "invested_amount",
        "planned_jobs",
        "by_sector",
        "by_region",
    }
    assert set(body["by_region"][0]) == {"id", "projects"}
    assert "Ала-Тоо" not in public.text
    assert applicant.get("/api/v1/portfolio/summary").status_code == 403
    assert client.get("/api/v1/portfolio/projects").status_code == 403
