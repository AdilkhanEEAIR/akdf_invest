from datetime import timedelta
from typing import Any
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.contracts.models import Contract, ContractKind, ContractStatus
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
