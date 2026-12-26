from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError, ErrorDetail
from app.core.storage import FileStorage
from app.core.workdays import local_date
from app.modules.applications.public import application_record, decision_record
from app.modules.contracts.lifecycle import CANCELLABLE, log
from app.modules.contracts.models import Contract, ContractKind, ContractStatus
from app.modules.contracts.reading import ContractRead, read_contract
from app.modules.organizations.public import OrganizationRead, get_organization
from app.modules.portfolio.public import active_project
from app.modules.reports.public import contract_document
from app.modules.rules.public import active_profile
from app.modules.users.public import UserRead, UserRole

DATES = ("decision_on", "planned_exit_on")
FUND_NAME = "Азербайджано-Кыргызский фонд развития"
ABSENT = "нет"
CODES = {ContractKind.INVESTMENT: "И", ContractKind.SHAREHOLDERS: "У"}
REQUIRED = {
    ContractKind.INVESTMENT: ("company_address", "company_director", "company_account"),
    ContractKind.SHAREHOLDERS: ("company_address", "company_director", "founders"),
}


class ContractCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    kind: ContractKind
    fund_signatory: str = Field(min_length=5, max_length=150)
    special_terms: str | None = Field(default=None, max_length=4000)


@dataclass(frozen=True)
class ContractFiles:
    storage: FileStorage
    templates_dir: Path


def _account(company: OrganizationRead | None) -> str | None:
    if company is None or not company.accounts:
        return None
    account = company.accounts[0]
    return f"{account.bank}, {account.currency}, счёт оканчивается на {account.last_digits}"


def _founders(company: OrganizationRead | None) -> str | None:
    if company is None or not company.founders:
        return None
    return ", ".join(f"{row.full_name} ({row.share_percent:g} %)" for row in company.founders)


def _terms(
    session: Session, user: UserRead, project_id: UUID, data: ContractCreate
) -> dict[str, Any]:
    project = active_project(session, user, project_id, (UserRole.ANALYST,))
    application = application_record(session, project.application_id)
    decision = decision_record(session, project.application_id)
    company = get_organization(session, project.organization_id)
    offset = active_profile(session).config.utc_offset_hours
    decided = local_date(decision.created_at, offset) if decision else project.investment_date
    return {
        "application_number": application.number if application else None,
        "project_title": project.title,
        "fund_name": FUND_NAME,
        "fund_signatory": data.fund_signatory,
        "company_name": company.legal_name if company else None,
        "company_inn": company.inn if company else None,
        "company_address": company.address if company else None,
        "company_director": company.director_full_name if company else None,
        "company_account": _account(company),
        "founders": _founders(company),
        "amount": project.invested_amount,
        "share_percent": project.fund_share_percent,
        "conditions": decision.conditions if decision else None,
        "special_terms": data.special_terms or None,
        "decision_on": decided.isoformat(),
        "planned_exit_on": project.planned_exit_date.isoformat(),
    }


def _check_complete(kind: ContractKind, terms: dict[str, Any]) -> None:
    missing = [name for name in REQUIRED[kind] if not terms[name]]
    if missing:
        raise AppError(
            "contract.data_missing",
            409,
            details=[
                ErrorDetail(field=name, code="required", message="required") for name in missing
            ],
        )


def _versions(session: Session, project_id: UUID, kind: ContractKind) -> list[Contract]:
    query = (
        select(Contract)
        .where(Contract.project_id == project_id, Contract.kind == kind)
        .order_by(Contract.version_no)
    )
    return list(session.scalars(query))


def _printed(terms: dict[str, Any], number: str) -> dict[str, object]:
    return {
        **terms,
        **{name: date.fromisoformat(terms[name]) for name in DATES},
        "conditions": terms["conditions"] or ABSENT,
        "special_terms": terms["special_terms"] or ABSENT,
        "number": number,
    }


def create_contract(
    session: Session, user: UserRead, project_id: UUID, files: ContractFiles, data: ContractCreate
) -> ContractRead:
    terms = _terms(session, user, project_id, data)
    versions = _versions(session, project_id, data.kind)
    if any(row.status == ContractStatus.SIGNED for row in versions):
        raise AppError("contract.already_signed", 409)
    _check_complete(data.kind, terms)
    version_no = versions[-1].version_no + 1 if versions else 1
    number = f"{terms['application_number']}-{CODES[data.kind]}-{version_no}"
    content = contract_document(session, files.templates_dir, data.kind, _printed(terms, number))
    for row in versions:
        if row.status in CANCELLABLE:
            row.status = ContractStatus.CANCELLED
    contract = Contract(
        project_id=project_id,
        kind=data.kind,
        version_no=version_no,
        terms=terms,
        file_key=files.storage.save(content),
        created_by_id=user.id,
    )
    session.add(contract)
    session.flush()
    log(session, user, contract, "created")
    session.commit()
    return read_contract(session, user, contract)
