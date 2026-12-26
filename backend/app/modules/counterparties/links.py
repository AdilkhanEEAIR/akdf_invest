from collections import defaultdict
from collections.abc import Iterable
from enum import StrEnum
from typing import Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import current_time
from app.core.errors import AppError
from app.modules.applications.public import (
    ApplicationRef,
    get_accessible_application,
    latest_application,
)
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.counterparties.collecting import add_counterparty, company_by_inn, participants
from app.modules.counterparties.models import (
    Counterparty,
    CounterpartyKind,
    CounterpartyLink,
    CounterpartyMatch,
    LinkSource,
    Relation,
)
from app.modules.counterparties.names import name_key, same_person
from app.modules.users.public import UserRead, UserRole, active_staff, full_names

READERS = frozenset({UserRole.ANALYST, UserRole.BOARD})


class Match(StrEnum):
    EXACT = "exact"
    CONFIRMED = "confirmed"
    POSSIBLE = "possible"
    REJECTED = "rejected"


class RelationRead(BaseModel):
    relation: Relation
    detail: str | None


class ParticipantRead(BaseModel):
    id: UUID
    name: str
    kind: CounterpartyKind
    relations: list[RelationRead]


class OtherCompany(BaseModel):
    id: UUID
    name: str
    relations: list[RelationRead]
    application: ApplicationRef | None


class LinkItem(BaseModel):
    participant: ParticipantRead
    other: OtherCompany
    match: Match
    decided_by: str | None


class ManualLink(BaseModel):
    id: UUID
    name: str
    kind: CounterpartyKind
    inn: str | None
    relation: Relation
    detail: str | None
    added_by: str


class BoardMatch(BaseModel):
    participant_name: str
    relations: list[RelationRead]
    member_name: str


class CompanyLinks(BaseModel):
    can_edit: bool
    items: list[LinkItem]
    manual: list[ManualLink]
    members: list[BoardMatch]


class LinkCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    kind: CounterpartyKind
    name: str = Field(min_length=2, max_length=200)
    inn: str | None = Field(default=None, pattern=r"^\d{14}$")
    relation: Relation
    detail: str = Field(min_length=3, max_length=300)

    @model_validator(mode="after")
    def _person_has_no_inn(self) -> Self:
        if self.kind == CounterpartyKind.PERSON and self.inn is not None:
            msg = "the number is stored only for companies"
            raise ValueError(msg)
        return self


class MatchDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    participant_id: UUID
    other_id: UUID
    is_same: bool


def _pair(first: UUID, second: UUID) -> tuple[UUID, UUID]:
    return (first, second) if first.hex < second.hex else (second, first)


def _company_of(session: Session, organization_id: UUID) -> Counterparty | None:
    return session.scalars(
        select(Counterparty).where(Counterparty.organization_id == organization_id)
    ).one_or_none()


def _namesakes(session: Session, person: Counterparty) -> list[Counterparty]:
    longest = max(person.name_key.split(), key=len, default="")
    if not longest:
        return []
    rows = session.scalars(
        select(Counterparty).where(
            Counterparty.kind == person.kind,
            Counterparty.id != person.id,
            Counterparty.name_key.contains(longest, autoescape=True),
        )
    )
    if person.kind == CounterpartyKind.COMPANY:
        return [
            row for row in rows if row.name_key == person.name_key and not (row.inn and person.inn)
        ]
    return [row for row in rows if same_person(row.name_key, person.name_key)]


def _relations(links: Iterable[CounterpartyLink]) -> list[RelationRead]:
    order = list(Relation)
    found = [RelationRead(relation=Relation(row.relation), detail=row.detail) for row in links]
    return sorted(found, key=lambda item: order.index(item.relation))


class _Reader:
    def __init__(self, session: Session, user: UserRead, company: Counterparty) -> None:
        self.session = session
        self.user = user
        self.company = company
        self.own: dict[UUID, list[CounterpartyLink]] = defaultdict(list)
        self.links = list(
            session.scalars(
                select(CounterpartyLink)
                .where(CounterpartyLink.company_id == company.id)
                .order_by(CounterpartyLink.created_at)
            )
        )
        for link in self.links:
            self.own[link.counterparty_id].append(link)
        self.people = sorted(
            (session.get_one(Counterparty, party_id) for party_id in self.own),
            key=lambda person: person.name,
        )

    def _participant(self, row: Counterparty) -> ParticipantRead:
        return ParticipantRead(
            id=row.id,
            name=row.name,
            kind=CounterpartyKind(row.kind),
            relations=_relations(self.own[row.id]),
        )

    def _elsewhere(self, row: Counterparty) -> dict[UUID, list[CounterpartyLink]]:
        grouped: dict[UUID, list[CounterpartyLink]] = defaultdict(list)
        for link in self.session.scalars(
            select(CounterpartyLink).where(
                CounterpartyLink.counterparty_id == row.id,
                CounterpartyLink.company_id != self.company.id,
            )
        ):
            grouped[link.company_id].append(link)
        if row.organization_id is not None and row.id != self.company.id:
            grouped.setdefault(row.id, [])
        return grouped

    def _decision(self, first: UUID, second: UUID) -> CounterpartyMatch | None:
        low, high = _pair(first, second)
        return self.session.scalars(
            select(CounterpartyMatch).where(
                CounterpartyMatch.first_id == low, CounterpartyMatch.second_id == high
            )
        ).one_or_none()

    def _items_for(
        self, person: Counterparty, found: Counterparty, match: Match, decided_by: str | None
    ) -> list[LinkItem]:
        items = []
        for company_id, links in self._elsewhere(found).items():
            company = self.session.get_one(Counterparty, company_id)
            reference = (
                latest_application(self.session, self.user, company.organization_id)
                if company.organization_id
                else None
            )
            items.append(
                LinkItem(
                    participant=self._participant(person),
                    other=OtherCompany(
                        id=found.id,
                        name=company.name,
                        relations=_relations(links),
                        application=reference,
                    ),
                    match=match,
                    decided_by=decided_by,
                )
            )
        return items

    def items(self) -> list[LinkItem]:
        found: list[LinkItem] = []
        for person in [self.company, *self.people]:
            found += self._items_for(person, person, Match.EXACT, None)
            for namesake in _namesakes(self.session, person):
                if namesake.id in self.own or namesake.id == self.company.id:
                    continue
                decision = self._decision(person.id, namesake.id)
                match, author = Match.POSSIBLE, None
                if decision is not None:
                    match = Match.CONFIRMED if decision.is_same else Match.REJECTED
                    names = full_names(self.session, {decision.decided_by_id})
                    author = names.get(decision.decided_by_id)
                found += self._items_for(person, namesake, match, author)
        order = list(Match)
        return sorted(found, key=lambda item: order.index(item.match))

    def manual(self) -> list[ManualLink]:
        rows = [row for row in self.links if row.source == LinkSource.MANUAL]
        names = full_names(self.session, {row.created_by_id for row in rows if row.created_by_id})
        people = {person.id: person for person in self.people}
        return [
            ManualLink(
                id=row.id,
                name=people[row.counterparty_id].name,
                kind=CounterpartyKind(people[row.counterparty_id].kind),
                inn=people[row.counterparty_id].inn,
                relation=Relation(row.relation),
                detail=row.detail,
                added_by=names.get(row.created_by_id, "") if row.created_by_id else "",
            )
            for row in rows
        ]

    def members(self) -> list[BoardMatch]:
        staff = (
            [self.user]
            if self.user.role == UserRole.BOARD
            else active_staff(self.session, (UserRole.BOARD,))
        )
        return [
            BoardMatch(
                participant_name=person.name,
                relations=_relations(self.own[person.id]),
                member_name=member.full_name,
            )
            for person in self.people
            if person.kind == CounterpartyKind.PERSON
            for member in staff
            if same_person(person.name_key, name_key(member.full_name))
        ]


def _open(
    session: Session, user: UserRead, application_id: UUID, *, editing: bool = False
) -> Counterparty | None:
    if user.role not in READERS or (editing and user.role != UserRole.ANALYST):
        raise AppError("auth.forbidden", 403)
    application = get_accessible_application(session, user, application_id)
    company = _company_of(session, application.organization_id)
    if company is None and editing:
        raise AppError("resource.not_found", 404)
    return company


def _read(session: Session, user: UserRead, company: Counterparty | None) -> CompanyLinks:
    can_edit = user.role == UserRole.ANALYST and company is not None
    if company is None:
        return CompanyLinks(can_edit=can_edit, items=[], manual=[], members=[])
    reader = _Reader(session, user, company)
    return CompanyLinks(
        can_edit=can_edit, items=reader.items(), manual=reader.manual(), members=reader.members()
    )


def _log(session: Session, user: UserRead, action: str, application_id: UUID, value: str) -> None:
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(f"company_link.{action}", "application", application_id, {"value": value}),
    )
    session.commit()


def list_links(session: Session, user: UserRead, application_id: UUID) -> CompanyLinks:
    return _read(session, user, _open(session, user, application_id))


def _party(session: Session, company: Counterparty, data: LinkCreate) -> Counterparty:
    if data.inn is not None:
        found = company_by_inn(session, data.inn)
        if found is not None and found.id == company.id:
            raise AppError("company_link.exists", 409)
        return found or add_counterparty(session, data.name, data.kind, data.inn)
    known = participants(session, company.id).get(name_key(data.name))
    return known or add_counterparty(session, data.name, data.kind)


def add_link(
    session: Session, user: UserRead, application_id: UUID, data: LinkCreate
) -> CompanyLinks:
    company = _open(session, user, application_id, editing=True)
    if company is None:
        raise AppError("resource.not_found", 404)
    party = _party(session, company, data)
    exists = session.scalars(
        select(CounterpartyLink.id).where(
            CounterpartyLink.counterparty_id == party.id,
            CounterpartyLink.company_id == company.id,
            CounterpartyLink.relation == data.relation.value,
        )
    ).first()
    if exists is not None:
        raise AppError("company_link.exists", 409)
    session.add(
        CounterpartyLink(
            counterparty_id=party.id,
            company_id=company.id,
            relation=data.relation.value,
            detail=data.detail,
            source=LinkSource.MANUAL.value,
            created_by_id=user.id,
        )
    )
    _log(session, user, "added", application_id, data.relation.value)
    return _read(session, user, company)


def remove_link(
    session: Session, user: UserRead, application_id: UUID, link_id: UUID
) -> CompanyLinks:
    company = _open(session, user, application_id, editing=True)
    link = session.get(CounterpartyLink, link_id)
    if (
        company is None
        or link is None
        or link.company_id != company.id
        or link.source != LinkSource.MANUAL
    ):
        raise AppError("resource.not_found", 404)
    session.delete(link)
    _log(session, user, "removed", application_id, link.relation)
    return _read(session, user, company)


def decide_match(
    session: Session, user: UserRead, application_id: UUID, data: MatchDecision
) -> CompanyLinks:
    company = _open(session, user, application_id, editing=True)
    shown = _read(session, user, company).items
    if not any(
        (item.participant.id, item.other.id) == (data.participant_id, data.other_id)
        and item.match != Match.EXACT
        for item in shown
    ):
        raise AppError("resource.not_found", 404)
    low, high = _pair(data.participant_id, data.other_id)
    row = session.scalars(
        select(CounterpartyMatch).where(
            CounterpartyMatch.first_id == low, CounterpartyMatch.second_id == high
        )
    ).one_or_none() or CounterpartyMatch(first_id=low, second_id=high)
    row.is_same, row.decided_by_id = data.is_same, user.id
    row.decided_at = current_time()
    session.add(row)
    _log(session, user, "match_decided", application_id, "same" if data.is_same else "different")
    return _read(session, user, company)
