from datetime import timedelta
from pathlib import Path
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.storage import FileStorage
from app.demo.pdf import build_scan_pdf
from app.demo.timeline import stamp_contract
from app.modules.contracts import public as contracts
from app.modules.users.public import UserRead

TEMPLATES = Path(__file__).parents[2] / "templates"
SIGNATORY = "Эркин Член правления"
REMARK = "Добавьте срок возврата денег, если проект не начнётся в течение года."
FIXED = "Если проект не начнётся в течение года, Компания возвращает полученную сумму за 60 дней."


def _create(
    session: Session, analyst: UserRead, project_id: UUID, storage: FileStorage, **fields: str
) -> UUID:
    data = contracts.ContractCreate.model_validate({"fund_signatory": SIGNATORY, **fields})
    files = contracts.ContractFiles(storage, TEMPLATES)
    return contracts.create_contract(session, analyst, project_id, files, data).id


def _send(session: Session, analyst: UserRead, contract_id: UUID, people: list[UserRead]) -> None:
    data = contracts.ContractSend(approver_ids=[person.id for person in people])
    contracts.send_contract(session, analyst, contract_id, data)


def _answer(session: Session, person: UserRead, contract_id: UUID, note: str | None = None) -> None:
    data = contracts.ContractDecide.model_validate(
        {"decision": "returned" if note else "approved", "note": note}
    )
    contracts.decide_contract(session, person, contract_id, data)


def signed_story(
    session: Session, storage: FileStorage, project_id: UUID, people: list[UserRead]
) -> None:
    analyst, *approvers = people
    first = _create(session, analyst, project_id, storage, kind="investment")
    _send(session, analyst, first, approvers)
    _answer(session, approvers[0], first, REMARK)
    second = _create(session, analyst, project_id, storage, kind="investment", special_terms=FIXED)
    agreement = _create(session, analyst, project_id, storage, kind="shareholders")
    for contract_id in (second, agreement):
        _send(session, analyst, contract_id, approvers)
        for person in approvers:
            _answer(session, person, contract_id)
    scan = contracts.SignedScan(clock.utc_now().date(), "signed.pdf", build_scan_pdf(1))
    contracts.sign_contract(session, analyst, second, storage, scan)


def waiting_story(
    session: Session, storage: FileStorage, project_id: UUID, people: list[UserRead]
) -> None:
    analyst, *approvers = people
    contract_id = _create(session, analyst, project_id, storage, kind="investment")
    _send(session, analyst, contract_id, approvers)
    _answer(session, approvers[0], contract_id)


def old_story(
    session: Session, storage: FileStorage, project_id: UUID, people: list[UserRead], days_ago: int
) -> None:
    analyst, *approvers = people
    contract_id = _create(session, analyst, project_id, storage, kind="investment")
    _send(session, analyst, contract_id, approvers)
    for person in approvers:
        _answer(session, person, contract_id)
    moment = clock.utc_now() - timedelta(days=days_ago)
    scan = contracts.SignedScan(moment.date(), "signed.pdf", build_scan_pdf(1))
    contracts.sign_contract(session, analyst, contract_id, storage, scan)
    stamp_contract(session, contract_id, moment)
