import pytest
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.audit.models import AuditLog
from app.modules.integrations.gateway import Exchange, call, is_enabled, switch
from app.modules.integrations.models import IntegrationExchange, Operation
from app.modules.integrations.ports import (
    CompanyRecord,
    CompanyStatus,
    ExternalSystem,
    ExternalSystemError,
)
from app.modules.users.models import User, UserRole
from app.modules.users.public import UserRead
from app.modules.users.repository import UserRepository

REGISTRY = ExternalSystem.COMPANY_REGISTRY
EXCHANGE = Exchange(REGISTRY, Operation.CHECK, simulated=False)


class Registry:
    def __init__(self, *, broken: bool = False) -> None:
        self.broken = broken
        self.asked = 0

    def __call__(self) -> BaseModel:
        self.asked += 1
        if self.broken:
            raise ExternalSystemError
        return CompanyRecord(status=CompanyStatus.ACTIVE)


@pytest.fixture
def admin(db_session: Session) -> UserRead:
    user = User(
        email="admin@example.test", password_hash="hash", full_name="Админ", role=UserRole.ADMIN
    )
    return UserRead.model_validate(UserRepository(db_session).add(user))


def journal(session: Session) -> list[tuple[str, bool, object]]:
    rows = session.scalars(select(IntegrationExchange).order_by(IntegrationExchange.created_at))
    return [(row.outcome, row.simulated, row.answer) for row in rows]


def test_a_system_that_is_off_is_never_called(db_session: Session, admin: UserRead) -> None:
    registry = Registry()
    call(db_session, admin, EXCHANGE, registry)
    switch(db_session, admin, REGISTRY, enabled=False)

    with pytest.raises(AppError) as refused:
        call(db_session, admin, EXCHANGE, registry)

    assert refused.value.code == "integration.disabled"
    assert registry.asked == 1
    assert is_enabled(db_session, ExternalSystem.CREDIT_BUREAU)
    switch(db_session, admin, REGISTRY, enabled=True)
    call(db_session, admin, EXCHANGE, registry)
    assert registry.asked == 2


def test_a_failed_exchange_is_recorded_and_reported(db_session: Session, admin: UserRead) -> None:
    with pytest.raises(AppError) as failed:
        call(db_session, admin, EXCHANGE, Registry(broken=True))
    call(db_session, admin, EXCHANGE, Registry())

    assert failed.value.status_code == 502
    assert journal(db_session) == [("failed", False, None), ("ok", False, {"status": "active"})]


def test_the_audit_log_keeps_the_system_but_not_the_answer(
    db_session: Session, admin: UserRead
) -> None:
    switch(db_session, admin, REGISTRY, enabled=True)
    call(db_session, admin, EXCHANGE, Registry())
    switch(db_session, admin, REGISTRY, enabled=False)

    rows = db_session.scalars(
        select(AuditLog)
        .where(AuditLog.action.startswith("integration."))
        .order_by(AuditLog.created_at)
    )
    assert [(row.action, row.details) for row in rows] == [
        ("integration.requested", {"system": "company_registry", "outcome": "ok"}),
        ("integration.disabled", {"system": "company_registry"}),
    ]
