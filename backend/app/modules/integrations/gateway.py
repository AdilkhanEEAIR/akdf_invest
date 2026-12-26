from collections.abc import Callable
from dataclasses import dataclass
from time import perf_counter
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.audit.public import AuditActor, AuditEvent, record
from app.modules.integrations.models import (
    ExchangeOutcome,
    IntegrationExchange,
    IntegrationSetting,
    Operation,
)
from app.modules.integrations.ports import ExternalSystem, ExternalSystemError
from app.modules.users.public import UserRead

MILLISECONDS = 1000


@dataclass(frozen=True)
class Exchange:
    system: ExternalSystem
    operation: Operation
    simulated: bool
    application_id: UUID | None = None


def is_enabled(session: Session, system: ExternalSystem) -> bool:
    setting = session.get(IntegrationSetting, system.value)
    return setting is None or setting.is_enabled


def switch(session: Session, user: UserRead, system: ExternalSystem, *, enabled: bool) -> None:
    if is_enabled(session, system) == enabled:
        return
    session.merge(
        IntegrationSetting(system=system.value, is_enabled=enabled, updated_by_id=user.id)
    )
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent(
            "integration.enabled" if enabled else "integration.disabled",
            "integration",
            None,
            {"system": system.value},
        ),
    )
    session.commit()


def call(
    session: Session, user: UserRead, exchange: Exchange, request: Callable[[], BaseModel]
) -> None:
    if not is_enabled(session, exchange.system):
        raise AppError("integration.disabled", 409)
    started = perf_counter()
    answer: BaseModel | None = None
    try:
        answer = request()
    except ExternalSystemError:
        outcome = ExchangeOutcome.FAILED
    else:
        outcome = ExchangeOutcome.OK
    session.add(
        IntegrationExchange(
            system=exchange.system.value,
            operation=exchange.operation.value,
            application_id=exchange.application_id,
            requested_by_id=user.id,
            outcome=outcome.value,
            simulated=exchange.simulated,
            answer=answer.model_dump(mode="json") if answer else None,
            duration_ms=round((perf_counter() - started) * MILLISECONDS),
        )
    )
    details: dict[str, object] = {"system": exchange.system.value, "outcome": outcome.value}
    entity = "application" if exchange.application_id else "integration"
    record(
        session,
        AuditActor(role=user.role, user_id=user.id),
        AuditEvent("integration.requested", entity, exchange.application_id, details),
    )
    session.commit()
    if answer is None:
        raise AppError("integration.unavailable", 502)
