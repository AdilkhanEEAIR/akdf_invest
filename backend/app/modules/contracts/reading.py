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
from app.modules.users.public import UserRead, UserRole, full_names

SHOWN_TO_COMPANY = (ContractStatus.APPROVED, ContractStatus.SIGNED)
APPROVERS = (UserRole.EXPERT, UserRole.BOARD)


class ApprovalRead(BaseModel):
    position: int
    approver_id: UUID
    approver_name: str | None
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


def read_contract(session: Session, user: UserRead, contract: Contract) -> ContractRead:
    staff = user.role != UserRole.APPLICANT
    approvals = approvals_of(session, contract.id) if staff else []
    names = full_names(session, {contract.created_by_id, *(row.approver_id for row in approvals)})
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
                decision=ApprovalDecision(row.decision),
                note=row.note,
                decided_at=row.decided_at,
            )
            for row in approvals
        ],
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
