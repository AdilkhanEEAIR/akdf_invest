from collections.abc import Callable
from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.applications.public import get_accessible_application
from app.modules.documents.public import is_document_accepted
from app.modules.integrations.gateway import Exchange, call, is_enabled
from app.modules.integrations.models import ExchangeOutcome, IntegrationExchange, Operation
from app.modules.integrations.ports import CompanyRecord, CreditRecord, ExternalSystem
from app.modules.integrations.registry import SYSTEMS
from app.modules.users.public import UserRead, UserRole, full_names

READERS = frozenset({UserRole.ANALYST, UserRole.BOARD})
CONSENT = "credit_history_consent"
ASKERS: dict[ExternalSystem, Callable[[str], CompanyRecord | CreditRecord]] = {
    ExternalSystem.COMPANY_REGISTRY: SYSTEMS.company_registry.company,
    ExternalSystem.CREDIT_BUREAU: SYSTEMS.credit_bureau.history,
}


class CompanyCheckRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    system: ExternalSystem


class CompanyAnswer(BaseModel):
    answer: dict[str, Any]
    simulated: bool
    created_at: datetime
    requested_by: str


class CompanyCheck(BaseModel):
    system: ExternalSystem
    is_enabled: bool
    can_request: bool
    needs_consent: bool
    last: CompanyAnswer | None


class CompanyCheckList(BaseModel):
    items: list[CompanyCheck]


def _inn(session: Session, user: UserRead, application_id: UUID) -> str | None:
    if user.role not in READERS:
        raise AppError("auth.forbidden", 403)
    snapshot = get_accessible_application(session, user, application_id).company_snapshot or {}
    value = snapshot.get("inn")
    return value if isinstance(value, str) else None


def _last(session: Session, application_id: UUID, system: ExternalSystem) -> CompanyAnswer | None:
    row = session.scalars(
        select(IntegrationExchange)
        .where(
            IntegrationExchange.application_id == application_id,
            IntegrationExchange.system == system.value,
            IntegrationExchange.outcome == ExchangeOutcome.OK.value,
        )
        .order_by(IntegrationExchange.created_at.desc())
        .limit(1)
    ).first()
    if row is None:
        return None
    return CompanyAnswer(
        answer=row.answer or {},
        simulated=row.simulated,
        created_at=row.created_at,
        requested_by=full_names(session, {row.requested_by_id}).get(row.requested_by_id, ""),
    )


def _lacks_consent(session: Session, application_id: UUID, system: ExternalSystem) -> bool:
    return system == ExternalSystem.CREDIT_BUREAU and not is_document_accepted(
        session, application_id, CONSENT
    )


def list_checks(session: Session, user: UserRead, application_id: UUID) -> CompanyCheckList:
    inn = _inn(session, user, application_id)
    items = []
    for system in ASKERS:
        enabled = is_enabled(session, system)
        lacks = _lacks_consent(session, application_id, system)
        items.append(
            CompanyCheck(
                system=system,
                is_enabled=enabled,
                can_request=user.role == UserRole.ANALYST
                and enabled
                and not lacks
                and inn is not None,
                needs_consent=lacks,
                last=_last(session, application_id, system),
            )
        )
    return CompanyCheckList(items=items)


def request_check(
    session: Session, user: UserRead, application_id: UUID, system: ExternalSystem
) -> CompanyCheckList:
    inn = _inn(session, user, application_id)
    ask = ASKERS.get(system)
    if user.role != UserRole.ANALYST:
        raise AppError("auth.forbidden", 403)
    if ask is None or inn is None:
        raise AppError("resource.not_found", 404)
    if _lacks_consent(session, application_id, system):
        raise AppError("integration.no_consent", 409)
    exchange = Exchange(system, Operation.REQUEST, SYSTEMS.is_simulated(system), application_id)
    call(session, user, exchange, lambda: ask(inn))
    return list_checks(session, user, application_id)
