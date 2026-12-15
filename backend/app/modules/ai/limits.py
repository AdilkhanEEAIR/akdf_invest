import math
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core import clock
from app.modules.ai.models import LLMProviderState, LLMUsageWindow, WindowKind
from app.modules.ai.types import (
    LLMRequest,
    ModelConfig,
    OutputTruncatedError,
    ProviderError,
    ProviderRejectedError,
    ProviderResponse,
    RateLimitedError,
)

CHARACTERS_PER_TOKEN = 2.5
BACKOFF_BASE_SECONDS = 30
BACKOFF_LIMIT_SECONDS = 900
AUTH_PAUSE_SECONDS = 3600
AUTH_STATUSES = frozenset({401, 402, 403})


def estimate_tokens(request: LLMRequest) -> int:
    text = len(request.system) + len(request.user)
    return math.ceil(text / CHARACTERS_PER_TOKEN) + request.max_output_tokens


def backoff_seconds(failures: int) -> float:
    return float(min(BACKOFF_BASE_SECONDS * 2**failures, BACKOFF_LIMIT_SECONDS))


def pause_for(error: ProviderError, failures: int) -> float | None:
    if isinstance(error, OutputTruncatedError):
        return None
    if isinstance(error, RateLimitedError):
        return error.retry_after if error.retry_after is not None else backoff_seconds(failures)
    if isinstance(error, ProviderRejectedError):
        return AUTH_PAUSE_SECONDS if error.status_code in AUTH_STATUSES else None
    return backoff_seconds(failures)


def window_start(kind: WindowKind, now: datetime) -> datetime:
    if kind is WindowKind.MINUTE:
        return now.replace(second=0, microsecond=0)
    return now.replace(hour=0, minute=0, second=0, microsecond=0)


def _counter_name(model: ModelConfig, kind: WindowKind) -> str:
    if kind is WindowKind.DAY and model.usage_group:
        return model.usage_group
    return model.model


def _limits(model: ModelConfig, kind: WindowKind) -> tuple[int | None, int | None]:
    if kind is WindowKind.MINUTE:
        return model.requests_per_minute, model.tokens_per_minute
    return model.requests_per_day, model.tokens_per_day


class UsageTracker:
    def __init__(self, journal: sessionmaker[Session]) -> None:
        self.journal = journal

    def _find_window(
        self, session: Session, model: ModelConfig, kind: WindowKind
    ) -> LLMUsageWindow | None:
        return session.scalars(
            select(LLMUsageWindow).where(
                LLMUsageWindow.provider == model.provider,
                LLMUsageWindow.model == _counter_name(model, kind),
                LLMUsageWindow.window_kind == kind.value,
                LLMUsageWindow.window_start == window_start(kind, clock.utc_now()),
            )
        ).one_or_none()

    def _window(self, session: Session, model: ModelConfig, kind: WindowKind) -> LLMUsageWindow:
        found = self._find_window(session, model, kind)
        if found is not None:
            return found
        window = LLMUsageWindow(
            provider=model.provider,
            model=_counter_name(model, kind),
            window_kind=kind.value,
            window_start=window_start(kind, clock.utc_now()),
            requests=0,
            tokens=0,
        )
        session.add(window)
        return window

    def _state(self, session: Session, model: ModelConfig) -> LLMProviderState:
        found = session.scalars(
            select(LLMProviderState).where(
                LLMProviderState.provider == model.provider,
                LLMProviderState.model == model.model,
            )
        ).one_or_none()
        if found is not None:
            return found
        state = LLMProviderState(provider=model.provider, model=model.model, consecutive_failures=0)
        session.add(state)
        session.flush()
        return state

    def blocked_reason(self, model: ModelConfig, estimate: int) -> str | None:
        now = clock.utc_now()
        if estimate > model.context_window:
            return f"request of about {estimate} tokens does not fit the context window"
        with self.journal() as session:
            state = session.scalars(
                select(LLMProviderState).where(
                    LLMProviderState.provider == model.provider,
                    LLMProviderState.model == model.model,
                )
            ).one_or_none()
            if state is not None and state.cooldown_until and state.cooldown_until > now:
                return f"paused until {state.cooldown_until.isoformat()}"
            for kind in WindowKind:
                requests_limit, tokens_limit = _limits(model, kind)
                window = self._find_window(session, model, kind)
                requests, tokens = (window.requests, window.tokens) if window else (0, 0)
                if requests_limit is not None and requests + 1 > requests_limit:
                    return f"{kind.value} request limit {requests_limit} reached"
                if tokens_limit is not None and tokens + estimate > tokens_limit:
                    return f"{kind.value} token limit {tokens_limit} reached"
        return None

    def reserve(self, model: ModelConfig, estimate: int) -> None:
        with self.journal() as session:
            for kind in WindowKind:
                window = self._window(session, model, kind)
                window.requests += 1
                window.tokens += estimate
            session.commit()

    def settle(self, model: ModelConfig, estimate: int, response: ProviderResponse) -> None:
        if response.prompt_tokens is None or response.completion_tokens is None:
            return
        delta = response.prompt_tokens + response.completion_tokens - estimate
        with self.journal() as session:
            for kind in WindowKind:
                window = self._window(session, model, kind)
                window.tokens = max(window.tokens + delta, 0)
            session.commit()

    def succeeded(self, model: ModelConfig) -> None:
        with self.journal() as session:
            state = self._state(session, model)
            state.consecutive_failures = 0
            state.cooldown_until = None
            state.last_error = None
            session.commit()

    def failed(self, model: ModelConfig, error: ProviderError) -> None:
        with self.journal() as session:
            state = self._state(session, model)
            pause = pause_for(error, state.consecutive_failures)
            state.last_error = str(error)[:500]
            if pause is not None:
                state.cooldown_until = clock.utc_now() + timedelta(seconds=pause)
                state.consecutive_failures += 1
            session.commit()
