from collections.abc import Sequence
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.modules.organizations.models import (
    AccountCurrency,
    OrganizationAccount,
    OrganizationPerson,
    PersonKind,
)

WHOLE = Decimal(100)


class Founder(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid", str_strip_whitespace=True)

    full_name: str = Field(min_length=2, max_length=200)
    share_percent: float = Field(gt=0, le=100, multiple_of=0.01)
    is_beneficiary: bool = False


class Manager(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid", str_strip_whitespace=True)

    full_name: str = Field(min_length=2, max_length=200)
    position: str | None = Field(default=None, max_length=100)


class Account(BaseModel):
    model_config = ConfigDict(from_attributes=True, extra="forbid", str_strip_whitespace=True)

    bank: str = Field(min_length=2, max_length=150)
    currency: AccountCurrency
    last_digits: str = Field(pattern=r"^\d{4}$")


class OwnershipLists(BaseModel):
    founders: list[Founder] = []
    managers: list[Manager] = []
    accounts: list[Account] = []


def share_total(founders: Sequence[Founder]) -> Decimal:
    return sum((Decimal(str(item.share_percent)) for item in founders), Decimal())


def ownership_problems(lists: OwnershipLists) -> list[tuple[str, str]]:
    problems = []
    if share_total(lists.founders) != WHOLE:
        problems.append(("founders", "shares_not_whole"))
    if not lists.managers:
        problems.append(("managers", "required"))
    return problems


def _people(session: Session, organization_id: UUID, kind: PersonKind) -> list[OrganizationPerson]:
    return list(
        session.scalars(
            select(OrganizationPerson)
            .where(
                OrganizationPerson.organization_id == organization_id,
                OrganizationPerson.kind == kind,
            )
            .order_by(OrganizationPerson.position_no)
        )
    )


def read_lists(session: Session, organization_id: UUID) -> OwnershipLists:
    accounts = session.scalars(
        select(OrganizationAccount)
        .where(OrganizationAccount.organization_id == organization_id)
        .order_by(OrganizationAccount.position_no)
    )
    return OwnershipLists(
        founders=[
            Founder.model_validate(item)
            for item in _people(session, organization_id, PersonKind.FOUNDER)
        ],
        managers=[
            Manager.model_validate(item)
            for item in _people(session, organization_id, PersonKind.MANAGER)
        ],
        accounts=[Account.model_validate(item) for item in accounts],
    )


def replace_people(
    session: Session,
    organization_id: UUID,
    kind: PersonKind,
    people: Sequence[Founder | Manager],
) -> None:
    session.execute(
        delete(OrganizationPerson).where(
            OrganizationPerson.organization_id == organization_id, OrganizationPerson.kind == kind
        )
    )
    session.add_all(
        OrganizationPerson(
            organization_id=organization_id, kind=kind, position_no=number, **person.model_dump()
        )
        for number, person in enumerate(people, start=1)
    )
    session.flush()


def replace_accounts(session: Session, organization_id: UUID, accounts: Sequence[Account]) -> None:
    session.execute(
        delete(OrganizationAccount).where(OrganizationAccount.organization_id == organization_id)
    )
    session.add_all(
        OrganizationAccount(
            organization_id=organization_id, position_no=number, **account.model_dump()
        )
        for number, account in enumerate(accounts, start=1)
    )
    session.flush()
