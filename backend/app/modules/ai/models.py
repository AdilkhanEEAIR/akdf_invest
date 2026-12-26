from datetime import datetime
from enum import StrEnum
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, CreatedMixin, IdMixin, current_time, enum_check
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


class WindowKind(StrEnum):
    MINUTE = "minute"
    DAY = "day"


class LLMUsageWindow(IdMixin, Base):
    __tablename__ = "llm_usage_windows"
    __table_args__ = (
        CheckConstraint(enum_check("window_kind", WindowKind), name="window_kind"),
        UniqueConstraint("provider", "model", "window_kind", "window_start"),
    )

    provider: Mapped[str] = mapped_column(String(30))
    model: Mapped[str] = mapped_column(String(100))
    window_kind: Mapped[str] = mapped_column(String(10))
    window_start: Mapped[datetime]
    requests: Mapped[int] = mapped_column(default=0)
    tokens: Mapped[int] = mapped_column(default=0)


class LLMProviderState(IdMixin, Base):
    __tablename__ = "llm_provider_states"
    __table_args__ = (UniqueConstraint("provider", "model"),)

    provider: Mapped[str] = mapped_column(String(30))
    model: Mapped[str] = mapped_column(String(100))
    cooldown_until: Mapped[datetime | None]
    consecutive_failures: Mapped[int] = mapped_column(default=0)
    last_error: Mapped[str | None] = mapped_column(String(500))
    updated_at: Mapped[datetime] = mapped_column(default=current_time, onupdate=current_time)


class LLMCacheEntry(IdMixin, CreatedMixin, Base):
    __tablename__ = "llm_cache"

    cache_key: Mapped[str] = mapped_column(String(64), unique=True)
    task: Mapped[str] = mapped_column(String(20))
    response: Mapped[dict[str, object]] = mapped_column(JSON)
    provider: Mapped[str] = mapped_column(String(30))
    model: Mapped[str] = mapped_column(String(100))
    expires_at: Mapped[datetime | None]
    hit_count: Mapped[int] = mapped_column(default=0)


class AnalysisKind(StrEnum):
    EXTRACTION = "extraction"
    CLASSIFICATION = "classification"
    COMPARISON = "comparison"
    SUMMARY = "summary"
    FINANCIAL_MODEL = "financial_model"
    COMPLETENESS = "completeness"
    CONCLUSION_DRAFT = "conclusion_draft"
    BANK_STATEMENT = "bank_statement"


class AnalysisStatus(StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    SUCCEEDED = "succeeded"
    FAILED = "failed"


class AIAnalysis(IdMixin, CreatedMixin, Base):
    __tablename__ = "ai_analyses"
    __table_args__ = (
        CheckConstraint(enum_check("kind", AnalysisKind), name="kind"),
        CheckConstraint(enum_check("status", AnalysisStatus), name="status"),
        UniqueConstraint("application_id", "kind", "input_hash", "prompt_version"),
        Index("ix_ai_analyses_current", "application_id", "kind", "is_current"),
    )

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"))
    kind: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20), default=AnalysisStatus.PENDING)
    input_hash: Mapped[str] = mapped_column(String(64))
    prompt_version: Mapped[str] = mapped_column(String(20))
    result: Mapped[dict[str, object] | None] = mapped_column(JSON)
    provider: Mapped[str | None] = mapped_column(String(30))
    model: Mapped[str | None] = mapped_column(String(100))
    error_code: Mapped[str | None] = mapped_column(String(50))
    is_current: Mapped[bool] = mapped_column(default=True)
    updated_at: Mapped[datetime] = mapped_column(default=current_time, onupdate=current_time)


class ProjectQuestion(IdMixin, CreatedMixin, Base):
    __tablename__ = "project_questions"
    __table_args__ = (Index("ix_project_questions_application", "application_id", "created_at"),)

    application_id: Mapped[UUID] = mapped_column(ForeignKey("applications.id"))
    author_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"))
    question: Mapped[str] = mapped_column(String(300))
    statements: Mapped[list[dict[str, object]]] = mapped_column(JSON)
    viewed: Mapped[list[dict[str, object]]] = mapped_column(JSON)
    unread: Mapped[list[str]] = mapped_column(JSON)
    hidden: Mapped[int]
    provider: Mapped[str] = mapped_column(String(30))
    model: Mapped[str] = mapped_column(String(100))
