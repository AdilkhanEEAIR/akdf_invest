from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.portfolio.models import Obligation, PortfolioProject
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.document_helpers import PDF_BYTES
from tests.api.test_review_api import APPROVAL, conclude, to_committee, url

BASE = "/api/v1/portfolio"
CONDITIONS = "- Заключить договор залога\n\n- Открыть отдельный счёт проекта"


@pytest.fixture
def project(
    applicant: TestClient, analyst: TestClient, board: TestClient, db_session: Session
) -> str:
    application_id = submitted(applicant, db_session)
    conclude(
        analyst,
        application_id,
        recommendation="approve_with_conditions",
        conditions=CONDITIONS,
    )
    to_committee(analyst, application_id)
    made = board.post(
        url(application_id, "/decision"),
        json={**APPROVAL, "conditions": CONDITIONS},
        headers=CLIENT,
    )
    assert made.status_code == 201, made.text
    return str(db_session.scalars(select(PortfolioProject.id)).one())


def listed(client: TestClient, project: str) -> list[dict[str, Any]]:
    response = client.get(f"{BASE}/projects/{project}/obligations")
    assert response.status_code == 200, response.text
    items: list[dict[str, Any]] = response.json()["items"]
    return items


def add(analyst: TestClient, project: str, **fields: Any) -> Any:
    body = {"title": "Страховать оборудование", "kind": "one_time", **fields}
    return analyst.post(f"{BASE}/projects/{project}/obligations", json=body, headers=CLIENT)


def review(analyst: TestClient, obligation: str, action: str, note: str | None = None) -> Any:
    return analyst.post(
        f"{BASE}/obligations/{obligation}/review",
        json={"action": action, "note": note},
        headers=CLIENT,
    )


def prove(client: TestClient, obligation: str, name: str = "proof.pdf") -> Any:
    return client.post(
        f"{BASE}/obligations/{obligation}/submit",
        data={"comment": "Договор подписан"},
        files={"file": (name, PDF_BYTES, "application/pdf")},
        headers=CLIENT,
    )


def test_conditions_of_the_decision_become_obligations(
    applicant: TestClient, board: TestClient, project: str
) -> None:
    items = listed(applicant, project)

    assert {(i["title"], i["kind"], i["status"], i["due_on"]) for i in items} == {
        ("Заключить договор залога", "before_funding", "open", None),
        ("Открыть отдельный счёт проекта", "before_funding", "open", None),
    }
    [own] = applicant.get(f"{BASE}/my-projects").json()["items"]
    assert (own["id"], own["open_obligations"], own["overdue_obligations"]) == (project, 2, 0)
    assert board.get(f"{BASE}/my-projects").status_code == 403


def test_a_proof_is_returned_and_then_accepted(
    applicant: TestClient, analyst: TestClient, project: str
) -> None:
    obligation = listed(analyst, project)[0]["id"]

    assert prove(applicant, obligation, "proof.exe").status_code == 415
    sent = prove(applicant, obligation).json()
    assert (sent["status"], sent["file"]["filename"]) == ("submitted", "proof.pdf")
    assert prove(applicant, obligation).status_code == 409
    file = analyst.get(f"{BASE}/files/{sent['file']['id']}")
    assert file.content == PDF_BYTES

    assert review(analyst, obligation, "return").status_code == 422
    returned = review(analyst, obligation, "return", "Нет подписи банка").json()
    assert (returned["status"], returned["note"]) == ("open", "Нет подписи банка")
    prove(applicant, obligation)
    accepted = review(analyst, obligation, "accept").json()
    assert (accepted["status"], accepted["note"]) == ("fulfilled", None)
    assert accepted["checked_by"]
    own = next(i for i in listed(applicant, project) if i["id"] == obligation)
    assert own["checked_by"] is None
    assert review(analyst, obligation, "waive", "Ошибка").status_code == 409


def test_a_recurring_obligation_gets_the_next_due_date(
    analyst: TestClient, project: str, db_session: Session
) -> None:
    today = clock.utc_now().date()
    made = add(
        analyst,
        project,
        title="Передавать выписку по счёту",
        kind="recurring",
        period="quarter",
        due_on="2027-01-31",
    ).json()

    assert review(analyst, made["id"], "accept").status_code == 422
    review(analyst, made["id"], "accept", "Выписка проверена на встрече")

    series = [i for i in listed(analyst, project) if i["kind"] == "recurring"]
    assert [(i["status"], i["due_on"]) for i in series] == [
        ("open", "2027-04-30"),
        ("fulfilled", "2027-01-31"),
    ]
    last = db_session.scalars(select(Obligation).where(Obligation.status == "open")).all()[-1]
    last_project = db_session.get(PortfolioProject, last.project_id)
    assert last_project is not None
    last_project.planned_exit_date = today
    db_session.commit()
    review(analyst, series[0]["id"], "waive", "Счёт закрыт")
    assert sum(i["kind"] == "recurring" for i in listed(analyst, project)) == 2


def test_overdue_and_breached_come_first(
    applicant: TestClient, analyst: TestClient, project: str
) -> None:
    yesterday = (clock.utc_now() - timedelta(days=2)).date().isoformat()
    late = add(analyst, project, due_on=yesterday).json()
    assert late["overdue"] is True
    broken = add(analyst, project, title="Не брать кредиты").json()
    review(analyst, broken["id"], "breach", "Взят кредит без согласия")

    items = listed(analyst, project)

    assert {i["id"] for i in items[:2]} == {late["id"], broken["id"]}
    prove(applicant, late["id"])
    assert listed(analyst, project)[0]["overdue"] is False
    assert prove(applicant, broken["id"]).status_code == 200


def test_wrong_shapes_and_strangers_are_refused(
    applicant: TestClient,
    analyst: TestClient,
    project: str,
    staff_login: StaffLogin,
    db_session: Session,
) -> None:
    obligation = listed(analyst, project)[0]["id"]
    expert = staff_login("expert", "expert@example.test")

    assert add(analyst, project, kind="recurring").status_code == 422
    assert add(analyst, project, period="year").status_code == 422
    assert add(applicant, project).status_code == 403
    assert review(applicant, obligation, "waive", "Не нужно").status_code == 403
    assert prove(analyst, obligation).status_code == 403
    assert expert.get(f"{BASE}/projects/{project}/obligations").status_code == 404

    row = db_session.scalars(select(PortfolioProject)).one()
    row.status = "exited"
    db_session.commit()
    assert add(analyst, project).status_code == 409
    assert prove(applicant, obligation).status_code == 409
