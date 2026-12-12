from datetime import date, datetime, time, timedelta
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.pagination import PageParams
from app.modules.audit.models import AuditLog


class AuditFilters(BaseModel):
    actor_id: UUID | None = None
    action: str | None = Field(default=None, max_length=60)
    entity_type: str | None = Field(default=None, max_length=40)
    entity_id: str | None = Field(default=None, max_length=36)
    date_from: date | None = None
    date_to: date | None = None


class AuditEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_at: datetime
    actor_id: UUID | None
    actor_name: str | None = None
    actor_role: str
    action: str
    entity_type: str
    entity_id: str | None
    request_id: str | None
    ip_address: str | None
    details: dict[str, object]


def _day(value: date) -> datetime:
    return datetime.combine(value, time.min, tzinfo=clock.utc_now().tzinfo)


def list_entries(
    session: Session, filters: AuditFilters, pagination: PageParams
) -> tuple[list[AuditEntry], int]:
    query = select(AuditLog)
    if filters.actor_id:
        query = query.where(AuditLog.actor_id == filters.actor_id)
    if filters.action:
        query = query.where(AuditLog.action == filters.action)
    if filters.entity_type:
        query = query.where(AuditLog.entity_type == filters.entity_type)
    if filters.entity_id:
        query = query.where(AuditLog.entity_id == filters.entity_id)
    if filters.date_from:
        query = query.where(AuditLog.created_at >= _day(filters.date_from))
    if filters.date_to:
        query = query.where(AuditLog.created_at < _day(filters.date_to + timedelta(days=1)))
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = session.scalars(
        query.order_by(AuditLog.created_at.desc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    )
    return [AuditEntry.model_validate(row) for row in rows], total
