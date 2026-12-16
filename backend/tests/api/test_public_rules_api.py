from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.rules.models import RuleEvaluation
from tests.api.auth_helpers import CLIENT


def sector_id(client: TestClient, code: str) -> str:
    items = client.get("/api/v1/references/sectors").json()["items"]
    found: str = next(item["id"] for item in items if item["code"] == code)
    return found


def precheck(client: TestClient, lang: str = "ru", **overrides: Any) -> Any:
    body: dict[str, Any] = {
        "country_code": "KG",
        "sector_id": sector_id(client, "agro_industry"),
        "financing_type": "equity",
        "total_project_cost": 1_000_000,
        "requested_amount": 400_000,
        "own_contribution": 600_000,
        "investment_term_months": 60,
        "has_prohibited_activity": False,
    }
    return client.post(
        "/api/v1/precheck",
        json=body | overrides,
        headers={**CLIENT, "Accept-Language": lang},
    )


def test_sectors_mark_the_priority_ones(client: TestClient) -> None:
    items = client.get("/api/v1/references/sectors").json()["items"]

    plain = {item["code"] for item in items if not item["is_priority"]}
    assert len(items) == 20
    assert plain == {"other"}
    assert all(item["name_ru"] and item["name_ky"] and item["name_en"] for item in items)
    assert next(item for item in items if item["code"] == "tourism")["name_ky"] == "Туризм"


def test_regions_have_names_and_coordinates(client: TestClient) -> None:
    items = client.get("/api/v1/references/regions").json()["items"]

    naryn = next(item for item in items if item["code"] == "naryn")
    assert len(items) == 9
    assert naryn["name_en"] == "Naryn Region"
    assert 40 < naryn["latitude"] < 44


def test_fund_conditions_follow_the_language(client: TestClient) -> None:
    russian = client.get("/api/v1/fund/conditions").json()
    english = client.get("/api/v1/fund/conditions", headers={"Accept-Language": "en"}).json()

    assert russian["currency"] == "USD"
    assert russian["decision_deadline_months"] == 2
    assert russian["parameters"]["max_fund_share_percent"] == 49
    assert russian["conditions"][1]["title"] == "Доля фонда"
    assert english["conditions"][1]["title"] == "Fund share"


def test_eligible_precheck(client: TestClient) -> None:
    response = precheck(client)

    assert response.status_code == 200
    assert response.json()["overall"] == "eligible"
    assert len(response.json()["results"]) == 9


def test_precheck_explains_a_too_large_share(client: TestClient) -> None:
    result = precheck(client, lang="en", requested_amount=600_000).json()

    share = next(item for item in result["results"] if item["code"] == "R-003")
    assert result["overall"] == "not_eligible"
    assert share["explanation"] == "Fund share of 60% exceeds the 49% limit of the project cost"


def test_precheck_rejects_a_small_amount_and_a_small_own_contribution(client: TestClient) -> None:
    small = precheck(client, requested_amount=150_000).json()
    half = precheck(client, own_contribution=500_000).json()

    assert small["overall"] == half["overall"] == "not_eligible"
    assert [item["code"] for item in small["results"] if item["status"] == "fail"] == ["R-007"]
    assert [item["code"] for item in half["results"] if item["status"] == "fail"] == ["R-009"]


def test_precheck_requires_the_own_contribution(client: TestClient) -> None:
    response = precheck(client, own_contribution=None)

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "own_contribution"


def test_precheck_marks_prohibited_activity_and_non_priority_sector(client: TestClient) -> None:
    prohibited = precheck(client, has_prohibited_activity=True).json()
    trade = precheck(client, sector_id=sector_id(client, "trade")).json()
    other = precheck(client, sector_id=sector_id(client, "other")).json()

    assert prohibited["overall"] == "not_eligible"
    assert trade["overall"] == "eligible"
    assert other["overall"] == "eligible_with_warnings"


def test_precheck_rejects_an_unknown_sector(client: TestClient) -> None:
    response = precheck(client, sector_id="00000000-0000-0000-0000-000000000000")

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "sector_id"


def test_precheck_saves_nothing(client: TestClient, db_session: Session) -> None:
    precheck(client)

    assert db_session.scalar(select(func.count()).select_from(RuleEvaluation)) == 0


def test_precheck_is_rate_limited(client: TestClient) -> None:
    statuses = [precheck(client).status_code for _ in range(31)]

    assert statuses[:30] == [200] * 30
    assert statuses[30] == 429
