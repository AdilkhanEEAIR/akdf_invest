from dataclasses import dataclass
from datetime import date
from pathlib import Path
from uuid import UUID

from sqlalchemy.orm import Session

from app.core.errors import AppError, ErrorDetail
from app.core.storage import FileStorage
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.contracts.models import Contract, ContractStatus
from app.modules.contracts.reading import ContractRead, read_contract, visible_contract
from app.modules.documents.public import check_proof, clean_filename
from app.modules.portfolio.public import active_project, fund_today
from app.modules.users.public import UserRead, UserRole

WORD_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
SUFFIXES = {"application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png"}
CANCELLABLE = (ContractStatus.DRAFT, ContractStatus.ON_APPROVAL, ContractStatus.APPROVED)


@dataclass(frozen=True)
class SignedScan:
    signed_on: date
    filename: str | None
    content: bytes


@dataclass(frozen=True)
class ContractFile:
    path: Path
    filename: str
    mime_type: str


def log(session: Session, user: UserRead, contract: Contract, action: str, **more: object) -> None:
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(
            f"contract.{action}",
            "contract",
            contract.id,
            {
                "project_id": str(contract.project_id),
                "kind": contract.kind,
                "version": contract.version_no,
                **more,
            },
        ),
    )


def editable_contract(
    session: Session, user: UserRead, contract_id: UUID, statuses: tuple[ContractStatus, ...]
) -> Contract:
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    contract = visible_contract(session, user, contract_id)
    active_project(session, user, contract.project_id, (UserRole.ANALYST,))
    if contract.status not in statuses:
        raise AppError("resource.conflict", 409)
    return contract


def cancel_contract(session: Session, user: UserRead, contract_id: UUID) -> ContractRead:
    contract = editable_contract(session, user, contract_id, CANCELLABLE)
    contract.status = ContractStatus.CANCELLED
    log(session, user, contract, "cancelled")
    session.commit()
    return read_contract(session, user, contract)


def sign_contract(
    session: Session, user: UserRead, contract_id: UUID, storage: FileStorage, scan: SignedScan
) -> ContractRead:
    contract = editable_contract(session, user, contract_id, (ContractStatus.APPROVED,))
    if scan.signed_on > fund_today(session):
        detail = ErrorDetail(field="signed_on", code="in_future", message="in future")
        raise AppError("validation.failed", 422, details=[detail])
    mime = check_proof(clean_filename(scan.filename), scan.content)
    contract.scan_key = storage.save(scan.content)
    contract.scan_mime = mime
    contract.signed_on = scan.signed_on
    contract.status = ContractStatus.SIGNED
    log(session, user, contract, "signed")
    session.commit()
    return read_contract(session, user, contract)


def _name(contract: Contract) -> str:
    number = contract.terms.get("application_number") or "contract"
    return f"{number}-{contract.kind}-v{contract.version_no}"


def contract_file(
    session: Session, user: UserRead, contract_id: UUID, storage: FileStorage
) -> ContractFile:
    contract = visible_contract(session, user, contract_id)
    return ContractFile(storage.path_for(contract.file_key), f"{_name(contract)}.docx", WORD_MIME)


def contract_scan(
    session: Session, user: UserRead, contract_id: UUID, storage: FileStorage
) -> ContractFile:
    contract = visible_contract(session, user, contract_id)
    if contract.scan_key is None or contract.scan_mime is None:
        raise AppError("resource.not_found", 404)
    name = f"{_name(contract)}-signed{SUFFIXES.get(contract.scan_mime, '')}"
    return ContractFile(storage.path_for(contract.scan_key), name, contract.scan_mime)
