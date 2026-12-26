from datetime import datetime
from enum import StrEnum
from typing import Any
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, current_time, enum_check
from app.modules.integrations.ports import ExternalSystem


class Operation(StrEnum):
    CHECK = "check"
    REQUEST = "request"


class ExchangeOutcome(StrEnum):
    OK = "ok"
    FAILED = "failed"


class IntegrationSetting(Base):
    __tablename__ = "integration_settings"
    __table_args__ = (CheckConstraint(enum_check("system", ExternalSystem), name="system"),)

    system: Mapped[str] = mapped_column(String(20), primary_key=True)
    is_enabled: Mapped[bool]
    updated_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    updated_at: Mapped[datetime] = mapped_column(default=current_time, onupdate=current_time)


class IntegrationExchange(IdMixin, CreatedMixin, Base):
    __tablename__ = "integration_exchanges"
    __table_args__ = (
        CheckConstraint(enum_check("system", ExternalSystem), name="system"),
        CheckConstraint(enum_check("operation", Operation), name="operation"),
        CheckConstraint(enum_check("outcome", ExchangeOutcome), name="outcome"),
        Index("ix_integration_exchanges_application", "application_id", "system", "created_at"),
    )

    system: Mapped[str] = mapped_column(String(20))
    operation: Mapped[str] = mapped_column(String(10))
    application_id: Mapped[UUID | None] = mapped_column(ForeignKey("applications.id"))
    requested_by_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    outcome: Mapped[str] = mapped_column(String(10))
    simulated: Mapped[bool]
    answer: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    duration_ms: Mapped[int]
