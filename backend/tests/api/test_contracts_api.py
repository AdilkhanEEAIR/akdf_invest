import io
from datetime import timedelta
from typing import Any
from uuid import UUID

import pytest
from docx import Document
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.contracts.models import Contract, ContractKind, ContractStatus
from app.modules.organizations.models import AccountCurrency, Organization, OrganizationAccount
from app.modules.users.models import User
from tests.api.auth_helpers import CLIENT
from tests.api.conftest import StaffLogin
from tests.api.document_helpers import PDF_BYTES
from tests.api.test_obligations_api import project

__all__ = ["project"]

BASE = "/api/v1/contracts"


def user_id(db_session: Session, email: str) -> UUID:
    return db_session.scalars(select(User.id).where(User.email == email)).one()


def made(
    db_session: Session, project: str, status: ContractStatus, kind: str = ContractKind.INVESTMENT
) -> str:
    versions = select(Contract).where(Contract.project_id == UUID(project), Contract.kind == kind)
    contract = Contract(
        project_id=UUID(project),
        kind=kind,
        version_no=len(db_session.scalars(versions).all()) + 1,
        status=status,
        terms={"application_number": "APP-000001"},
        file_key="missing",
        created_by_id=user_id(db_session, "analyst@example.test"),
    )
    db_session.add(contract)
    db_session.commit()
    return str(contract.id)


def sign(client: TestClient, contract: str, day: str, name: str = "scan.pdf") -> Any:
    return client.post(
        f"{BASE}/{contract}/sign",
        data={"signed_on": day},
        files={"file": (name, PDF_BYTES, "application/pdf")},
        headers=CLIENT,
    )


def listed(client: TestClient, project: str) -> list[dict[str, Any]]:
    response = client.get(f"/api/v1/portfolio/projects/{project}/contracts")
    assert response.status_code == 200, response.text
    items: list[dict[str, Any]] = response.json()["items"]
    return items


@pytest.mark.parametrize("status", [ContractStatus.DRAFT, ContractStatus.ON_APPROVAL])
def test_an_unapproved_contract_cannot_be_signed(
    analyst: TestClient, project: str, db_session: Session, status: ContractStatus
) -> None:
    contract = made(db_session, project, status)

    refused = sign(analyst, contract, clock.utc_now().date().isoformat())

    assert refused.status_code == 409


def test_signing_needs_a_past_date_and_a_scan(
    analyst: TestClient, board: TestClient, project: str, db_session: Session
) -> None:
    contract = made(db_session, project, ContractStatus.APPROVED)
    today = clock.utc_now().date()

    assert sign(analyst, contract, (today + timedelta(days=3)).isoformat()).status_code == 422
    assert sign(analyst, contract, today.isoformat(), "scan.exe").status_code == 415
    assert sign(board, contract, today.isoformat()).status_code == 403
    signed = sign(analyst, contract, today.isoformat()).json()

    assert (signed["status"], signed["signed_on"], signed["has_scan"]) == (
        "signed",
        today.isoformat(),
        True,
    )
    scan = board.get(f"{BASE}/{contract}/scan")
    assert scan.content == PDF_BYTES
    assert "APP-000001-investment-v1-signed.pdf" in scan.headers["content-disposition"]
    assert sign(analyst, contract, today.isoformat()).status_code == 409
    assert analyst.post(f"{BASE}/{contract}/cancel", headers=CLIENT).status_code == 409


def test_the_company_sees_only_agreed_contracts(
    applicant: TestClient,
    analyst: TestClient,
    staff_login: StaffLogin,
    project: str,
    db_session: Session,
) -> None:
    draft = made(db_session, project, ContractStatus.DRAFT)
    agreed = made(db_session, project, ContractStatus.APPROVED, ContractKind.SHAREHOLDERS)
    expert = staff_login("expert", "expert@example.test")

    assert [item["id"] for item in listed(applicant, project)] == [agreed]
    assert listed(applicant, project)[0]["created_by"] is None
    assert len(listed(analyst, project)) == 2
    assert applicant.get(f"{BASE}/{draft}/file").status_code == 404
    assert expert.get(f"{BASE}/{agreed}/file").status_code == 404
    assert applicant.post(f"{BASE}/{agreed}/cancel", headers=CLIENT).status_code == 403
    cancelled = analyst.post(f"{BASE}/{agreed}/cancel", headers=CLIENT).json()
    assert cancelled["status"] == "cancelled"
    assert listed(applicant, project) == []


def build(analyst: TestClient, project: str, **fields: Any) -> Any:
    body = {"kind": "investment", "fund_signatory": "Асанов Марат", **fields}
    return analyst.post(
        f"/api/v1/portfolio/projects/{project}/contracts", json=body, headers=CLIENT
    )


def add_account(db_session: Session) -> None:
    organization = db_session.scalars(select(Organization.id)).one()
    db_session.add(
        OrganizationAccount(
            organization_id=organization,
            position_no=1,
            bank="Банк «Пример»",
            currency=AccountCurrency.USD,
            last_digits="4821",
        )
    )
    db_session.commit()


def text_of(client: TestClient, contract: str) -> str:
    response = client.get(f"{BASE}/{contract}/file")
    assert response.status_code == 200, response.text
    document = Document(io.BytesIO(response.content))
    cells = [cell.text for table in document.tables for row in table.rows for cell in row.cells]
    text = "\n".join([paragraph.text for paragraph in document.paragraphs] + cells)
    assert "{{" not in text
    return text.replace("\u00a0", " ")


def test_a_draft_takes_its_figures_from_the_decision(
    analyst: TestClient, project: str, db_session: Session
) -> None:
    missing = build(analyst, project)
    assert missing.status_code == 409
    assert missing.json()["error"]["code"] == "contract.data_missing"
    assert [item["field"] for item in missing.json()["error"]["details"]] == ["company_account"]

    add_account(db_session)
    first = build(analyst, project).json()
    second = build(analyst, project, special_terms="Отчёт каждый месяц").json()

    assert (second["version_no"], second["status"]) == (2, "draft")
    assert {item["id"]: item["status"] for item in listed(analyst, project)} == {
        first["id"]: "cancelled",
        second["id"]: "draft",
    }
    detail = analyst.get(f"/api/v1/portfolio/projects/{project}").json()
    assert second["terms"]["amount"] == detail["invested_amount"]
    text = text_of(analyst, second["id"])
    assert f"{detail['invested_amount']:,}".replace(",", " ") in text
    for part in ("Образец", "Асанов Марат", "оканчивается на 4821", "Отчёт каждый месяц"):
        assert part in text
    assert "Заключить договор залога" in text
    assert "Азербайджано-Кыргызский фонд развития" in text


def test_a_signed_contract_gets_no_new_versions(
    analyst: TestClient, board: TestClient, project: str, db_session: Session
) -> None:
    add_account(db_session)
    contract = build(analyst, project).json()["id"]
    row = db_session.get_one(Contract, UUID(contract))
    row.status = ContractStatus.APPROVED
    db_session.commit()
    sign(analyst, contract, clock.utc_now().date().isoformat())

    refused = build(analyst, project)

    assert refused.json()["error"]["code"] == "contract.already_signed"
    assert build(board, project).status_code == 403


def send(analyst: TestClient, contract: str, approvers: list[UUID]) -> Any:
    return analyst.post(
        f"{BASE}/{contract}/send",
        json={"approver_ids": [str(item) for item in approvers]},
        headers=CLIENT,
    )


def decide(client: TestClient, contract: str, decision: str, note: str | None = None) -> Any:
    return client.post(
        f"{BASE}/{contract}/decide", json={"decision": decision, "note": note}, headers=CLIENT
    )


def waiting(client: TestClient) -> list[str]:
    return [item["id"] for item in client.get(f"{BASE}/to-approve").json()["items"]]


@pytest.fixture
def expert(staff_login: StaffLogin) -> TestClient:
    return staff_login("expert", "expert@example.test")


@pytest.fixture
def approvers(expert: TestClient, board: TestClient, db_session: Session) -> list[UUID]:
    assert expert is not board
    return [
        user_id(db_session, "expert@example.test"),
        user_id(db_session, "board@example.test"),
    ]


@pytest.fixture
def contract(analyst: TestClient, project: str, db_session: Session) -> str:
    add_account(db_session)
    made_id: str = build(analyst, project).json()["id"]
    return made_id


def test_approvers_answer_one_after_another(
    analyst: TestClient,
    expert: TestClient,
    board: TestClient,
    approvers: list[UUID],
    contract: str,
) -> None:
    listing = analyst.get(f"{BASE}/approvers").json()["items"]
    assert {item["id"] for item in listing} == {str(item) for item in approvers}
    assert send(analyst, contract, [UUID(contract)]).status_code == 422
    assert send(analyst, contract, [approvers[0], approvers[0]]).status_code == 422
    assert send(analyst, contract, approvers).json()["status"] == "on_approval"

    assert (waiting(expert), waiting(board)) == ([contract], [])
    assert decide(board, contract, "approved").json()["error"]["code"] == "contract.not_your_turn"
    assert decide(expert, contract, "approved").json()["status"] == "on_approval"
    assert (waiting(expert), waiting(board)) == ([], [contract])
    done = decide(board, contract, "approved").json()

    assert done["status"] == "approved"
    assert [item["decision"] for item in done["approvals"]] == ["approved", "approved"]
    assert expert.get(f"{BASE}/{contract}/file").status_code == 200
    assert decide(board, contract, "approved").status_code == 409


def test_a_new_version_starts_the_approval_again(
    analyst: TestClient, expert: TestClient, approvers: list[UUID], project: str, contract: str
) -> None:
    send(analyst, contract, approvers)

    assert decide(expert, contract, "returned").status_code == 422
    returned = decide(expert, contract, "returned", "Нет срока возврата").json()
    assert (returned["status"], returned["approvals"][0]["note"]) == ("draft", "Нет срока возврата")
    refused = send(analyst, contract, approvers)
    assert refused.json()["error"]["code"] == "contract.needs_new_version"

    second = build(analyst, project).json()
    assert (second["version_no"], second["approvals"]) == (2, [])
    assert send(analyst, second["id"], approvers).json()["status"] == "on_approval"
    assert waiting(expert) == [second["id"]]


def test_the_company_learns_about_an_agreed_contract(
    applicant: TestClient, analyst: TestClient, expert: TestClient, project: str, contract: str
) -> None:
    staff = analyst.get(f"{BASE}/approvers").json()["items"]
    send(analyst, contract, [UUID(item["id"]) for item in staff if item["role"] == "expert"])
    decide(expert, contract, "approved")

    [own] = listed(applicant, project)
    news = applicant.get("/api/v1/notifications").json()["items"]

    assert (own["id"], own["approvals"]) == (contract, [])
    assert "contract.approved" in {item["type"] for item in news}


def test_two_versions_are_compared_field_by_field(
    analyst: TestClient, expert: TestClient, project: str, contract: str
) -> None:
    second = build(analyst, project, special_terms="Возврат за 60 дней").json()["id"]

    changes = analyst.get(f"{BASE}/{second}/compare/{contract}")

    assert changes.json()["items"] == [
        {"field": "special_terms", "before": None, "after": "Возврат за 60 дней"}
    ]
    assert expert.get(f"{BASE}/{second}/compare/{contract}").status_code == 403
