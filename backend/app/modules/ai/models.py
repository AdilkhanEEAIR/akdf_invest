from enum import StrEnum
from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, enum_check
from app.modules.ai.types import LLMTask


class CallOutcome(StrEnum):
    SUCCESS = "success"
    CACHE_HIT = "cache_hit"
    RATE_LIMITED = "rate_limited"
    TIMEOUT = "timeout"
    PROVIDER_ERROR = "provider_error"
    INVALID_OUTPUT = "invalid_output"
    SKIPPED_LIMIT = "skipped_limit"


class LLMCall(IdMixin, CreatedMixin, Base):
    __tablename__ = "llm_calls"
    __table_args__ = (
        CheckConstraint(enum_check("task", LLMTask), name="task"),
        CheckConstraint(enum_check("outcome", CallOutcome), name="outcome"),
        Index("ix_llm_calls_created", "created_at"),
        Index("ix_llm_calls_provider_created", "provider", "created_at"),
        Index("ix_llm_calls_task", "task"),
    )

    request_id: Mapped[str | None] = mapped_column(String(36))
    application_id: Mapped[UUID | None] = mapped_column(ForeignKey("applications.id"))
    task: Mapped[str] = mapped_column(String(20))
    provider: Mapped[str] = mapped_column(String(30))
    model: Mapped[str] = mapped_column(String(100))
    outcome: Mapped[str] = mapped_column(String(20))
    attempt: Mapped[int]
    chain_position: Mapped[int]
    prompt_tokens: Mapped[int | None]
    completion_tokens: Mapped[int | None]
    duration_ms: Mapped[int]
    error_message: Mapped[str | None] = mapped_column(String(500))
