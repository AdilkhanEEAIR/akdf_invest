from typing import Any
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.contracts.reading import visible_contract
from app.modules.users.public import UserRead, UserRole

READERS = (UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN)


class TermChange(BaseModel):
    field: str
    before: Any
    after: Any


class TermChanges(BaseModel):
    items: list[TermChange]


def changed_terms(before: dict[str, Any], after: dict[str, Any]) -> list[TermChange]:
    return [
        TermChange(field=name, before=before.get(name), after=after.get(name))
        for name in dict.fromkeys([*before, *after])
        if before.get(name) != after.get(name)
    ]


def compare_contracts(
    session: Session, user: UserRead, contract_id: UUID, other_id: UUID
) -> TermChanges:
    if user.role not in READERS:
        raise AppError("auth.forbidden", 403)
    contract = visible_contract(session, user, contract_id)
    other = visible_contract(session, user, other_id)
    if (contract.project_id, contract.kind) != (other.project_id, other.kind):
        raise AppError("resource.not_found", 404)
    before, after = sorted((contract, other), key=lambda row: row.version_no)
    return TermChanges(items=changed_terms(before.terms, after.terms))
