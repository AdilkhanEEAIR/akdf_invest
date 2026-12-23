from datetime import UTC, datetime
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.modules.applications.models import Application
from app.modules.rules.repository import ReferenceRepository
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT


def sector_id(db_session: Session, code: str) -> UUID:
    return next(item.id for item in ReferenceRepository(db_session).sectors() if item.code == code)


def three_applications(applicant: TestClient, db_session: Session) -> dict[str, str]:
    return {
        "clean": submitted(applicant, db_session, title="Сушка фруктов"),
        "trade": submitted(
            applicant, db_session, title="Оптовый склад", sector_id=sector_id(db_session, "other")
        ),
        "share": submitted(
            applicant,
            db_session,
            title="Солнечная станция",
            requested_amount=600_000,
            own_contribution=400_000,
        ),
    }


def ids(response: dict[str, list[dict[str, str]]]) -> set[str]:
    return {item["id"] for item in response["items"]}


def listed(analyst: TestClient, **params: str | bool) -> dict[str, list[dict[str, str]]]:
    response = analyst.get("/api/v1/applications", params=params)
    assert response.status_code == 200
    body: dict[str, list[dict[str, str]]] = response.json()
    return body


def test_filters_by_rule_result_sector_and_search(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    apps = three_applications(applicant, db_session)

    assert ids(listed(analyst, rule_overall="not_eligible")) == {apps["share"]}
    assert ids(listed(analyst, rule_overall="eligible_with_warnings")) == {apps["trade"]}
    assert ids(listed(analyst, sector_id=str(sector_id(db_session, "other")))) == {apps["trade"]}
    assert ids(listed(analyst, q="склад")) == {apps["trade"]}
    assert ids(listed(analyst, q="ала-тоо")) == set(apps.values())
    number = applicant.get(f"/api/v1/applications/{apps['clean']}").json()["number"]
    assert ids(listed(analyst, q=number.lower())) == {apps["clean"]}


def test_list_items_carry_company_analyst_and_rule_result(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    apps = three_applications(applicant, db_session)
    analyst.post(f"/api/v1/applications/{apps['clean']}/assign", headers=CLIENT)

    items = {item["id"]: item for item in listed(analyst)["items"]}

    assert items[apps["clean"]]["organization_name"] == "ОсОО «Ала-Тоо Агро»"
    assert items[apps["clean"]]["assigned_analyst_name"] == "Сотрудник analyst"
    assert items[apps["clean"]]["rule_overall"] == "eligible"
    assert items[apps["trade"]]["assigned_analyst_name"] is None


def test_sorting_and_overdue(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    apps = three_applications(applicant, db_session)
    late = db_session.get(Application, UUID(apps["trade"]))
    assert late is not None
    late.decision_due_at = datetime(2020, 1, 1, tzinfo=UTC)
    db_session.commit()

    by_amount = [item["id"] for item in listed(analyst, sort="-requested_amount")["items"]]
    by_due = [item["id"] for item in listed(analyst, sort="decision_due_at")["items"]]

    assert by_amount[0] == apps["share"]
    assert by_due[0] == apps["trade"]
    assert ids(listed(analyst, overdue=True)) == {apps["trade"]}
    assert analyst.get("/api/v1/applications", params={"sort": "title"}).status_code == 422


def test_pipeline_groups_by_stage_and_filters_mine(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    apps = three_applications(applicant, db_session)
    analyst.post(f"/api/v1/applications/{apps['clean']}/assign", headers=CLIENT)
    analyst.post(
        f"/api/v1/applications/{apps['trade']}/info-requests",
        json={"message": "Уточните площадь склада"},
        headers=CLIENT,
    )

    board = analyst.get("/api/v1/applications/pipeline", headers={"Accept-Language": "en"}).json()[
        "columns"
    ]
    mine = analyst.get("/api/v1/applications/pipeline", params={"mine": True}).json()["columns"]

    assert [(column["key"], column["title"], column["status"]) for column in board] == [
        ("new", "New", "submitted"),
        ("screening", "Screening", "in_review"),
        ("concept", "Concept", "in_review"),
        ("appraisal", "Appraisal", "in_review"),
        ("committee", "Committee", "committee"),
    ]
    assert ids(board[1]) == set(apps.values())
    assert board[1]["total"] == 3
    paused = next(item for item in board[1]["items"] if item["id"] == apps["trade"])
    assert paused["current_stage"]["is_paused"] is True
    assert ids(mine[1]) == {apps["clean"], apps["trade"]}
    assert applicant.get("/api/v1/applications/pipeline").status_code == 403


def test_pipeline_follows_the_stage_of_each_application(
    applicant: TestClient, analyst: TestClient, db_session: Session
) -> None:
    apps = three_applications(applicant, db_session)
    version = analyst.get(f"/api/v1/applications/{apps['clean']}").json()["version"]
    analyst.post(
        f"/api/v1/applications/{apps['clean']}/stages/advance",
        json={"version": version},
        headers=CLIENT,
    )

    board = analyst.get("/api/v1/applications/pipeline").json()["columns"]

    assert ids(board[2]) == {apps["clean"]}
    assert board[2]["stage_code"] == "concept"
    assert ids(board[1]) == {apps["trade"], apps["share"]}
