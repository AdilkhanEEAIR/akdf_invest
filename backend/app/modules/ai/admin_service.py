from datetime import date, datetime, time, timedelta
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.pagination import PageParams
from app.modules.ai.config import ModelSettings, load_llm_config
from app.modules.ai.factory import provider_keys
from app.modules.ai.limits import window_start
from app.modules.ai.models import CallOutcome, LLMCall, LLMProviderState, LLMUsageWindow, WindowKind
from app.modules.ai.types import LLMTask


class ModelLimitsRead(BaseModel):
    requests_per_minute: int | None
    requests_per_day: int | None
    tokens_per_minute: int | None
    tokens_per_day: int | None
    usage_group: str | None


class WindowUsage(BaseModel):
    requests: int = 0
    tokens: int = 0


class ProviderUsage(BaseModel):
    minute: WindowUsage
    day: WindowUsage


class ProviderStatus(BaseModel):
    provider: str
    model: str
    enabled: bool
    has_key: bool
    limits: ModelLimitsRead
    usage: ProviderUsage
    cooldown_until: datetime | None
    last_error: str | None


class ProvidersOverview(BaseModel):
    mode: str
    items: list[ProviderStatus]


class LLMCallRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_at: datetime
    request_id: str | None
    application_id: UUID | None
    task: LLMTask
    provider: str
    model: str
    outcome: CallOutcome
    attempt: int
    chain_position: int
    prompt_tokens: int | None
    completion_tokens: int | None
    duration_ms: int
    error_message: str | None


class CallFilters(BaseModel):
    provider: str | None = None
    task: LLMTask | None = None
    outcome: CallOutcome | None = None
    date_from: date | None = None
    date_to: date | None = None


def _usage(session: Session, model: ModelSettings, kind: WindowKind) -> WindowUsage:
    name = model.usage_group if kind is WindowKind.DAY and model.usage_group else model.model
    window = session.scalars(
        select(LLMUsageWindow).where(
            LLMUsageWindow.provider == model.provider,
            LLMUsageWindow.model == name,
            LLMUsageWindow.window_kind == kind.value,
            LLMUsageWindow.window_start == window_start(kind, clock.utc_now()),
        )
    ).one_or_none()
    if window is None:
        return WindowUsage()
    return WindowUsage(requests=window.requests, tokens=window.tokens)


def provider_overview(session: Session, settings: Settings) -> ProvidersOverview:
    config = load_llm_config(settings.llm_config_path)
    keys = provider_keys(settings)
    states = {
        (state.provider, state.model): state for state in session.scalars(select(LLMProviderState))
    }
    items = []
    for model in config.models:
        provider = config.providers[model.provider]
        state = states.get((model.provider, model.model))
        items.append(
            ProviderStatus(
                provider=model.provider,
                model=model.model,
                enabled=provider.enabled,
                has_key=bool(keys.get(provider.key_env)),
                limits=ModelLimitsRead.model_validate(model.model_dump()),
                usage=ProviderUsage(
                    minute=_usage(session, model, WindowKind.MINUTE),
                    day=_usage(session, model, WindowKind.DAY),
                ),
                cooldown_until=state.cooldown_until if state else None,
                last_error=state.last_error if state else None,
            )
        )
    return ProvidersOverview(mode=settings.llm_mode, items=items)


def _day_start(day: date) -> datetime:
    return datetime.combine(day, time.min, tzinfo=clock.utc_now().tzinfo)


def list_calls(
    session: Session, filters: CallFilters, pagination: PageParams
) -> tuple[list[LLMCallRead], int]:
    query = select(LLMCall)
    if filters.provider:
        query = query.where(LLMCall.provider == filters.provider)
    if filters.task:
        query = query.where(LLMCall.task == filters.task.value)
    if filters.outcome:
        query = query.where(LLMCall.outcome == filters.outcome.value)
    if filters.date_from:
        query = query.where(LLMCall.created_at >= _day_start(filters.date_from))
    if filters.date_to:
        query = query.where(LLMCall.created_at < _day_start(filters.date_to + timedelta(days=1)))
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = session.scalars(
        query.order_by(LLMCall.created_at.desc(), LLMCall.chain_position.desc())
        .offset(pagination.offset)
        .limit(pagination.page_size)
    )
    return [LLMCallRead.model_validate(row) for row in rows], total
