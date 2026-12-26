from datetime import date, timedelta
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.portfolio.models import PortfolioProject
from tests.api.auth_helpers import CLIENT
from tests.api.test_obligations_api import project

__all__ = ["project"]

BASE = "/api/v1/portfolio"
START = date(2024, 1, 1)


@pytest.fixture
def old(db_session: Session, project: str) -> str:
    item = db_session.get_one(PortfolioProject, UUID(project))
    item.investment_date = START
    db_session.commit()
    return project


def flow(client: TestClient, project: str, day: date, amount: int, kind: str) -> Any:
    body = {"paid_on": day.isoformat(), "amount": amount, "kind": kind}
    return client.post(f"{BASE}/projects/{project}/cashflows", json=body, headers=CLIENT)


def plan(client: TestClient, project: str, payments: list[tuple[date, int]]) -> Any:
    body = {
        "way": "founders_buyback",
        "planned_on": payments[-1][0].isoformat(),
        "payments": [{"due_on": day.isoformat(), "amount": amount} for day, amount in payments],
    }
    return client.put(f"{BASE}/projects/{project}/exit-plan", json=body, headers=CLIENT)


def test_an_open_project_is_estimated_and_an_exited_one_is_counted(
    applicant: TestClient, analyst: TestClient, board: TestClient, old: str
) -> None:
    flow(analyst, old, START, 100_000, "investment")
    alone = flow(analyst, old, date(2025, 1, 1), 10_000, "dividend").json()
    assert (alone["basis"], alone["invested"], alone["received"]) == ("none", 100_000, 10_000)
    assert (alone["moic"], alone["irr_percent"]) == (None, None)

    planned = plan(analyst, old, [(date(2028, 1, 1), 150_000)]).json()
    assert (planned["basis"], planned["expected"]) == ("estimate", 150_000)
    assert (planned["moic"], planned["irr_percent"]) == (1.6, 13.25)
    detail = board.get(f"{BASE}/projects/{old}").json()
    assert detail["planned_exit_date"] == "2028-01-01"

    today = clock.utc_now().date().isoformat()
    body = {"exited_at": today, "exit_note": "Доля продана"}
    assert analyst.post(f"{BASE}/projects/{old}/exit", json=body, headers=CLIENT).is_success
    actual = board.get(f"{BASE}/projects/{old}/returns").json()
    assert (actual["basis"], actual["expected"], actual["moic"]) == ("actual", 0, 0.1)
    [listed] = board.get(f"{BASE}/returns").json()["items"]
    assert (listed["project_id"], listed["status"], listed["moic"]) == (old, "exited", 0.1)
    assert applicant.get(f"{BASE}/returns").status_code == 403
    assert plan(analyst, old, [(date(2029, 1, 1), 1)]).status_code == 409
    assert applicant.get(f"{BASE}/projects/{old}/returns").status_code == 403


def test_paid_tranches_replace_a_manual_investment(analyst: TestClient, old: str) -> None:
    assert flow(analyst, old, START, 5_000, "investment").status_code == 201
    today = clock.utc_now().date()
    body = {"amount": 1000, "purpose": "Аванс", "planned_on": today.isoformat()}
    analyst.post(f"{BASE}/projects/{old}/tranches", json=body, headers=CLIENT)

    seen = analyst.get(f"{BASE}/projects/{old}/returns").json()
    assert (seen["has_tranches"], seen["invested"]) == (True, 5_000)
    refused = flow(analyst, old, START, 5_000, "investment")
    assert refused.status_code == 422
    assert refused.json()["error"]["details"][0]["field"] == "kind"


def test_flows_and_plans_check_dates_and_roles(
    analyst: TestClient, board: TestClient, old: str
) -> None:
    tomorrow = clock.utc_now().date() + timedelta(days=2)

    assert flow(analyst, old, tomorrow, 10, "dividend").status_code == 422
    assert flow(analyst, old, START - timedelta(days=1), 10, "dividend").status_code == 422
    assert flow(board, old, START, 10, "dividend").status_code == 403
    assert plan(analyst, old, [(START, 10)]).status_code == 422
    assert plan(board, old, [(tomorrow, 10)]).status_code == 403
    added = flow(analyst, old, START, 10, "dividend").json()["cashflows"][0]["id"]
    assert board.delete(f"{BASE}/cashflows/{added}", headers=CLIENT).status_code == 403
    left = analyst.delete(f"{BASE}/cashflows/{added}", headers=CLIENT).json()
    assert left["cashflows"] == []


def test_a_plan_is_replaced_and_kept_in_order(analyst: TestClient, old: str) -> None:
    plan(analyst, old, [(date(2030, 1, 1), 10), (date(2031, 1, 1), 20)])
    again = plan(analyst, old, [(date(2032, 1, 1), 40), (date(2029, 1, 1), 30)]).json()["plan"]

    assert [(item["due_on"], item["amount"]) for item in again["payments"]] == [
        ("2029-01-01", 30),
        ("2032-01-01", 40),
    ]
