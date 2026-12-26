from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import MailMode
from app.core.pagination import PageParams
from app.modules.users.models import MailStatus, MailTemplate, OutboxMessage, UserLocale


def masked(address: str) -> str:
    name, _, domain = address.partition("@")
    return f"{name[:1]}***@{domain}"


class MailFilters(BaseModel):
    status: MailStatus | None = None
    template: MailTemplate | None = None


class MailRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    address: str
    template: MailTemplate
    locale: UserLocale
    status: MailStatus
    attempts: int
    created_at: datetime
    sent_at: datetime | None
    error: str | None

    @field_validator("address")
    @classmethod
    def _hide_address(cls, value: str) -> str:
        return masked(value)


class MailPage(BaseModel):
    mode: MailMode
    items: list[MailRead]
    page: int
    page_size: int
    total: int


def list_mail(
    session: Session, mode: MailMode, filters: MailFilters, pagination: PageParams
) -> MailPage:
    query = select(OutboxMessage)
    if filters.status:
        query = query.where(OutboxMessage.status == filters.status)
    if filters.template:
        query = query.where(OutboxMessage.template == filters.template)
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = session.scalars(
        query.order_by(OutboxMessage.created_at.desc(), OutboxMessage.id)
        .offset(pagination.offset)
        .limit(pagination.page_size)
    )
    return MailPage(
        mode=mode,
        items=[MailRead.model_validate(row) for row in rows],
        page=pagination.page,
        page_size=pagination.page_size,
        total=total,
    )
