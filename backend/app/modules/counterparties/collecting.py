from dataclasses import dataclass
from typing import Any
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.events import ApplicationSubmitted
from app.modules.applications.public import submitted_company
from app.modules.counterparties.models import (
    Counterparty,
    CounterpartyKind,
    CounterpartyLink,
    LinkSource,
    Relation,
)
from app.modules.counterparties.names import is_company_name, name_key


@dataclass(frozen=True)
class Member:
    name: str
    relation: Relation
    detail: str | None = None


def _share(value: object) -> str | None:
    return f"{value:g}%" if isinstance(value, int | float) else None


def members_of(snapshot: dict[str, Any]) -> list[Member]:
    found = [
        Member(item["full_name"], Relation.FOUNDER, _share(item.get("share_percent")))
        for item in snapshot.get("founders") or []
    ]
    found += [
        Member(item["full_name"], Relation.MANAGER, item.get("position"))
        for item in snapshot.get("managers") or []
    ]
    director = snapshot.get("director_full_name")
    managers = {name_key(member.name) for member in found if member.relation == Relation.MANAGER}
    if isinstance(director, str) and director and name_key(director) not in managers:
        found.append(Member(director, Relation.DIRECTOR))
    unique: dict[tuple[str, Relation], Member] = {}
    for member in found:
        unique.setdefault((name_key(member.name), member.relation), member)
    return list(unique.values())


def company_by_inn(session: Session, inn: str) -> Counterparty | None:
    return session.scalars(select(Counterparty).where(Counterparty.inn == inn)).one_or_none()


def add_counterparty(
    session: Session, name: str, kind: CounterpartyKind, inn: str | None = None
) -> Counterparty:
    row = Counterparty(kind=kind.value, name=name, name_key=name_key(name), inn=inn)
    session.add(row)
    session.flush()
    return row


def _company(session: Session, organization_id: UUID, snapshot: dict[str, Any]) -> Counterparty:
    name, inn = snapshot["legal_name"], snapshot["inn"]
    row = session.scalars(
        select(Counterparty).where(Counterparty.organization_id == organization_id)
    ).one_or_none() or company_by_inn(session, inn)
    if row is None:
        row = add_counterparty(session, name, CounterpartyKind.COMPANY, inn)
    row.organization_id = organization_id
    row.name, row.name_key = name, name_key(name)
    if row.inn != inn and company_by_inn(session, inn) is None:
        row.inn = inn
    session.flush()
    return row


def participants(session: Session, company_id: UUID) -> dict[str, Counterparty]:
    rows = session.scalars(
        select(Counterparty)
        .join(CounterpartyLink, CounterpartyLink.counterparty_id == Counterparty.id)
        .where(CounterpartyLink.company_id == company_id)
    )
    return {row.name_key: row for row in rows}


def collect(session: Session, organization_id: UUID, snapshot: dict[str, Any]) -> None:
    company = _company(session, organization_id, snapshot)
    known = participants(session, company.id)
    session.execute(
        delete(CounterpartyLink).where(
            CounterpartyLink.company_id == company.id,
            CounterpartyLink.source == LinkSource.PROFILE.value,
        )
    )
    taken = {
        (party_id, relation)
        for party_id, relation in session.execute(
            select(CounterpartyLink.counterparty_id, CounterpartyLink.relation).where(
                CounterpartyLink.company_id == company.id
            )
        )
    }
    for member in members_of(snapshot):
        key = name_key(member.name)
        if key not in known:
            company_like = is_company_name(member.name)
            kind = CounterpartyKind.COMPANY if company_like else CounterpartyKind.PERSON
            known[key] = add_counterparty(session, member.name, kind)
        if (known[key].id, member.relation.value) in taken:
            continue
        session.add(
            CounterpartyLink(
                counterparty_id=known[key].id,
                company_id=company.id,
                relation=member.relation.value,
                detail=member.detail,
                source=LinkSource.PROFILE.value,
            )
        )
    session.flush()


def on_application_submitted(session: Session, event: ApplicationSubmitted) -> None:
    company = submitted_company(session, event.application_id)
    if company is not None:
        collect(session, company.organization_id, company.snapshot)
