from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import AppError, ErrorDetail
from app.modules.contracts.lifecycle import editable_contract, log
from app.modules.contracts.models import (
    ApprovalDecision,
    Contract,
    ContractApproval,
    ContractStatus,
)
from app.modules.contracts.reading import (
    APPROVERS,
    ContractRead,
    approvals_of,
    my_turn,
    read_contract,
    visible_contract,
    waiting_approval,
)
from app.modules.portfolio.public import ProjectBrief, project_brief
from app.modules.users.public import (
    Expertise,
    NotificationType,
    UserRead,
    UserRole,
    active_staff,
    instead_of,
    notify,
    organization_user_ids,
    replaced_by,
)


class ApproverRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    role: UserRole
    expertise: Expertise | None


class ApproverList(BaseModel):
    items: list[ApproverRead]


class ContractSend(BaseModel):
    model_config = ConfigDict(extra="forbid")

    approver_ids: Annotated[list[UUID], Field(min_length=1, max_length=5)]

    @model_validator(mode="after")
    def _no_repeats(self) -> Self:
        if len(set(self.approver_ids)) != len(self.approver_ids):
            msg = "an approver is listed twice"
            raise ValueError(msg)
        return self


class ContractDecide(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    decision: Literal[ApprovalDecision.APPROVED, ApprovalDecision.RETURNED]
    note: str | None = Field(default=None, max_length=2000)


class ContractToApprove(ContractRead):
    project_title: str


class ToApproveList(BaseModel):
    items: list[ContractToApprove]


def list_approvers(session: Session, user: UserRead) -> ApproverList:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    return ApproverList(
        items=[ApproverRead.model_validate(row) for row in active_staff(session, APPROVERS)]
    )


def _tell(
    session: Session, project: ProjectBrief, kind: NotificationType, user_ids: list[UUID | None]
) -> None:
    params = {"project_id": str(project.id), "title": project.title}
    notify(session, user_ids, kind, project.application_id, params)


def _tell_analyst(session: Session, contract: Contract, kind: NotificationType) -> None:
    project = project_brief(session, contract.project_id)
    _tell(session, project, kind, [contract.created_by_id, project.analyst_id])


def _ask(session: Session, contract: Contract, approver_id: UUID) -> None:
    project = project_brief(session, contract.project_id)
    _tell(session, project, NotificationType.CONTRACT_REQUESTED, [approver_id])


def send_contract(
    session: Session, user: UserRead, contract_id: UUID, data: ContractSend
) -> ContractRead:
    contract = editable_contract(session, user, contract_id, (ContractStatus.DRAFT,))
    if approvals_of(session, contract.id):
        raise AppError("contract.needs_new_version", 409)
    known = {row.id for row in active_staff(session, APPROVERS)}
    if not known.issuperset(data.approver_ids):
        detail = ErrorDetail(field="approver_ids", code="invalid", message="invalid")
        raise AppError("validation.failed", 422, details=[detail])
    session.add_all(
        ContractApproval(contract_id=contract.id, position=position, approver_id=approver)
        for position, approver in enumerate(data.approver_ids, start=1)
    )
    contract.status = ContractStatus.ON_APPROVAL
    _ask(session, contract, data.approver_ids[0])
    log(session, user, contract, "sent")
    session.commit()
    return read_contract(session, user, contract)


def _current(session: Session, contract: Contract) -> ContractApproval | None:
    return waiting_approval(contract, approvals_of(session, contract.id))


def _finish_approval(session: Session, contract: Contract) -> None:
    following = _current(session, contract)
    if following is not None:
        _ask(session, contract, following.approver_id)
        return
    contract.status = ContractStatus.APPROVED
    _tell_analyst(session, contract, NotificationType.CONTRACT_APPROVED)
    project = project_brief(session, contract.project_id)
    company: list[UUID | None] = [*organization_user_ids(session, project.organization_id)]
    _tell(session, project, NotificationType.CONTRACT_APPROVED, company)


def decide_contract(
    session: Session, user: UserRead, contract_id: UUID, data: ContractDecide
) -> ContractRead:
    if user.role not in APPROVERS:
        raise AppError("auth.forbidden", 403)
    contract = visible_contract(session, user, contract_id)
    current = _current(session, contract)
    if current is None or not my_turn(session, user, current):
        raise AppError("contract.not_your_turn", 409)
    if data.decision == ApprovalDecision.RETURNED and not data.note:
        detail = ErrorDetail(field="note", code="required", message="required")
        raise AppError("validation.failed", 422, details=[detail])
    current.decision = data.decision
    current.note = data.note
    current.decided_by_id = user.id
    current.decided_at = clock.utc_now()
    session.flush()
    if data.decision == ApprovalDecision.RETURNED:
        contract.status = ContractStatus.DRAFT
        _tell_analyst(session, contract, NotificationType.CONTRACT_RETURNED)
    else:
        _finish_approval(session, contract)
    absent = instead_of(session, user.id, current.approver_id)
    behalf = {"instead_of": str(absent)} if absent else {}
    log(session, user, contract, data.decision.value, **behalf)
    session.commit()
    return read_contract(session, user, contract)


def contracts_to_approve(session: Session, user: UserRead) -> ToApproveList:
    if user.role not in APPROVERS:
        raise AppError("auth.forbidden", 403)
    query = (
        select(Contract)
        .join(ContractApproval, ContractApproval.contract_id == Contract.id)
        .where(
            Contract.status == ContractStatus.ON_APPROVAL,
            ContractApproval.approver_id.in_([user.id, *replaced_by(session, user.id)]),
            ContractApproval.decision == ApprovalDecision.PENDING,
        )
        .order_by(Contract.created_at)
        .distinct()
    )
    items = []
    for contract in session.scalars(query):
        current = _current(session, contract)
        if my_turn(session, user, current):
            title = project_brief(session, contract.project_id).title
            read = read_contract(session, user, contract)
            items.append(ContractToApprove(**read.model_dump(), project_title=title))
    return ToApproveList(items=items)
