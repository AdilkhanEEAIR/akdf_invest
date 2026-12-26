from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.core import clock
from tests.api.auth_helpers import CLIENT
from tests.api.test_obligations_api import listed, project

__all__ = ["project"]

BASE = "/api/v1/portfolio"


@pytest.fixture
def approved(analyst: TestClient, project: str) -> int:
    amount: int = analyst.get(f"{BASE}/projects/{project}").json()["invested_amount"]
    return amount


def plan(analyst: TestClient, project: str, amount: int, **fields: Any) -> Any:
    body = {
        "amount": amount,
        "purpose": "Аванс за оборудование",
        "planned_on": (clock.utc_now().date() + timedelta(days=30)).isoformat(),
        **fields,
    }
    return analyst.post(f"{BASE}/projects/{project}/tranches", json=body, headers=CLIENT)


def state(client: TestClient, project: str) -> Any:
    response = client.get(f"{BASE}/projects/{project}/tranches")
    assert response.status_code == 200, response.text
    return response.json()


def test_tranches_never_exceed_the_approved_amount(
    applicant: TestClient, analyst: TestClient, project: str, approved: int
) -> None:
    first = plan(analyst, project, approved // 2).json()
    over = plan(analyst, project, approved)

    assert over.status_code == 409
    assert over.json()["error"]["code"] == "tranche.over_approved"
    second = plan(analyst, project, approved - approved // 2).json()
    assert [first["position"], second["position"]] == [1, 2]
    grown = {"amount": approved // 2 + 1, "purpose": "Аванс", "planned_on": first["planned_on"]}
    refused = analyst.patch(f"{BASE}/tranches/{first['id']}", json=grown, headers=CLIENT)
    assert refused.status_code == 409
    seen = state(applicant, project)
    assert (seen["approved_amount"], seen["planned_amount"], seen["released_amount"]) == (
        approved,
        approved,
        0,
    )
    assert plan(applicant, project, 1).status_code == 403


def test_a_planned_tranche_is_changed_and_deleted(
    analyst: TestClient, project: str, approved: int
) -> None:
    deposit = listed(analyst, project)[0]
    tranche = plan(analyst, project, approved, obligation_ids=[deposit["id"]]).json()

    assert tranche["conditions"] == [
        {"id": deposit["id"], "title": deposit["title"], "closed": False}
    ]
    changed = analyst.patch(
        f"{BASE}/tranches/{tranche['id']}",
        json={"amount": 1000, "purpose": "Проект", "planned_on": tranche["planned_on"]},
        headers=CLIENT,
    ).json()
    assert (changed["amount"], changed["conditions"]) == (1000, [])
    assert len(changed["blockers"]) == 2
    assert analyst.delete(f"{BASE}/tranches/{tranche['id']}", headers=CLIENT).status_code == 204
    assert state(analyst, project)["items"] == []
