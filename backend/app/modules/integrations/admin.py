from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.pagination import PageParams
from app.modules.integrations.gateway import Exchange, call, is_enabled, switch
from app.modules.integrations.models import ExchangeOutcome, IntegrationExchange, Operation
from app.modules.integrations.ports import ExternalSystem
from app.modules.integrations.registry import SYSTEMS
from app.modules.users.public import UserRead, full_names


class SystemRead(BaseModel):
    system: ExternalSystem
    is_enabled: bool
    simulated: bool
    last_at: datetime | None
    last_outcome: ExchangeOutcome | None


class SystemList(BaseModel):
    items: list[SystemRead]


class SystemSwitch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_enabled: bool


class ExchangeRead(BaseModel):
    id: UUID
    system: ExternalSystem
    operation: Operation
    outcome: ExchangeOutcome
    simulated: bool
    requested_by: str
    duration_ms: int
    created_at: datetime


class ExchangePage(BaseModel):
    items: list[ExchangeRead]
    page: int
    page_size: int
    total: int


def _last(session: Session, system: ExternalSystem) -> IntegrationExchange | None:
    return session.scalars(
        select(IntegrationExchange)
        .where(IntegrationExchange.system == system.value)
        .order_by(IntegrationExchange.created_at.desc())
        .limit(1)
    ).first()


def list_systems(session: Session) -> SystemList:
    items = []
    for system in ExternalSystem:
        last = _last(session, system)
        items.append(
            SystemRead(
                system=system,
                is_enabled=is_enabled(session, system),
                simulated=SYSTEMS.is_simulated(system),
                last_at=last.created_at if last else None,
                last_outcome=ExchangeOutcome(last.outcome) if last else None,
            )
        )
    return SystemList(items=items)


def switch_system(
    session: Session, user: UserRead, system: ExternalSystem, data: SystemSwitch
) -> SystemList:
    switch(session, user, system, enabled=data.is_enabled)
    return list_systems(session)


def check_system(session: Session, user: UserRead, system: ExternalSystem) -> SystemList:
    exchange = Exchange(system, Operation.CHECK, SYSTEMS.is_simulated(system))
    call(session, user, exchange, lambda: SYSTEMS.check(system))
    return list_systems(session)


def list_exchanges(
    session: Session, system: ExternalSystem | None, pagination: PageParams
) -> ExchangePage:
    query = select(IntegrationExchange)
    if system is not None:
        query = query.where(IntegrationExchange.system == system.value)
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = session.scalars(
        query.order_by(IntegrationExchange.created_at.desc(), IntegrationExchange.id)
        .offset((pagination.page - 1) * pagination.page_size)
        .limit(pagination.page_size)
    ).all()
    names = full_names(session, {row.requested_by_id for row in rows})
    return ExchangePage(
        items=[
            ExchangeRead(
                id=row.id,
                system=ExternalSystem(row.system),
                operation=Operation(row.operation),
                outcome=ExchangeOutcome(row.outcome),
                simulated=row.simulated,
                requested_by=names.get(row.requested_by_id, ""),
                duration_ms=row.duration_ms,
                created_at=row.created_at,
            )
            for row in rows
        ],
        page=pagination.page,
        page_size=pagination.page_size,
        total=total,
    )
