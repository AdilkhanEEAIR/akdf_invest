from datetime import date, datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.contracts.models import (
    ApprovalDecision,
    Contract,
    ContractApproval,
    ContractKind,
    ContractStatus,
)
from app.modules.portfolio.public import visible_project
from app.modules.users.public import UserRead, UserRole, full_names, instead_of

SHOWN_TO_COMPANY = (ContractStatus.APPROVED, ContractStatus.SIGNED)
APPROVERS = (UserRole.EXPERT, UserRole.BOARD)


class ApprovalRead(BaseModel):
    position: int
    approver_id: UUID
    approver_name: str | None
    decided_by_name: str | None
    decision: ApprovalDecision
    note: str | None
    decided_at: datetime | None


class ContractRead(BaseModel):
    id: UUID
    project_id: UUID
    kind: ContractKind
    version_no: int
    status: ContractStatus
    terms: dict[str, Any]
    signed_on: date | None
    has_scan: bool
    created_at: datetime
    created_by: str | None
    approvals: list[ApprovalRead]
    can_decide: bool


class ContractList(BaseModel):
    items: list[ContractRead]


def approvals_of(session: Session, contract_id: UUID) -> list[ContractApproval]:
    return list(
        session.scalars(
            select(ContractApproval)
            .where(ContractApproval.contract_id == contract_id)
            .order_by(ContractApproval.position)
        )
    )


def waiting_approval(contract: Contract, rows: list[ContractApproval]) -> ContractApproval | None:
    if contract.status != ContractStatus.ON_APPROVAL:
        return None
    return next((row for row in rows if row.decision == ApprovalDecision.PENDING), None)


def my_turn(session: Session, user: UserRead, row: ContractApproval | None) -> bool:
    if row is None or user.role not in APPROVERS:
        return False
    return row.approver_id == user.id or bool(instead_of(session, user.id, row.approver_id))


def read_contract(session: Session, user: UserRead, contract: Contract) -> ContractRead:
    staff = user.role != UserRole.APPLICANT
    approvals = approvals_of(session, contract.id) if staff else []
    people = {contract.created_by_id}
    for row in approvals:
        people |= {row.approver_id} | ({row.decided_by_id} if row.decided_by_id else set())
    names = full_names(session, people)
    return ContractRead(
        id=contract.id,
        project_id=contract.project_id,
        kind=ContractKind(contract.kind),
        version_no=contract.version_no,
        status=ContractStatus(contract.status),
        terms=contract.terms,
        signed_on=contract.signed_on,
        has_scan=contract.scan_key is not None,
        created_at=contract.created_at,
        created_by=names.get(contract.created_by_id) if staff else None,
        approvals=[
            ApprovalRead(
                position=row.position,
                approver_id=row.approver_id,
                approver_name=names.get(row.approver_id),
                decided_by_name=names.get(row.decided_by_id) if row.decided_by_id else None,
                decision=ApprovalDecision(row.decision),
                note=row.note,
                decided_at=row.decided_at,
            )
            for row in approvals
        ],
        can_decide=my_turn(session, user, waiting_approval(contract, approvals)),
    )


def visible_contract(session: Session, user: UserRead, contract_id: UUID) -> Contract:
    contract = session.get(Contract, contract_id)
    if contract is None:
        raise AppError("resource.not_found", 404)
    if user.role == UserRole.EXPERT:
        if all(row.approver_id != user.id for row in approvals_of(session, contract.id)):
            raise AppError("resource.not_found", 404)
        return contract
    visible_project(session, user, contract.project_id)
    if user.role == UserRole.APPLICANT and contract.status not in SHOWN_TO_COMPANY:
        raise AppError("resource.not_found", 404)
    return contract


def list_contracts(session: Session, user: UserRead, project_id: UUID) -> ContractList:
    project = visible_project(session, user, project_id)
    query = (
        select(Contract)
        .where(Contract.project_id == project.id)
        .order_by(Contract.kind, Contract.version_no.desc())
    )
    if user.role == UserRole.APPLICANT:
        query = query.where(Contract.status.in_(SHOWN_TO_COMPANY))
    return ContractList(items=[read_contract(session, user, row) for row in session.scalars(query)])
