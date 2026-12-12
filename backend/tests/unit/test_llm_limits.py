from datetime import UTC, datetime, timedelta

import pytest
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.db import Database
from app.modules.ai.limits import backoff_seconds, estimate_tokens, pause_for
from app.modules.ai.models import LLMCall, LLMProviderState, LLMUsageWindow
from app.modules.ai.public import ChainLink, Gateway, LLMRequest, LLMTask, ModelConfig
from app.modules.ai.types import (
    AllProvidersFailedError,
    ProviderError,
    ProviderRejectedError,
    ProviderResponse,
    ProviderTimeoutError,
    ProviderUnavailableError,
    RateLimitedError,
)

NOW = datetime(2026, 12, 12, 10, 30, 15, tzinfo=UTC)
REQUEST = LLMRequest(
    task=LLMTask.CLASSIFICATION,
    prompt_version="v1",
    system="Classify.",
    user="x" * 250,
    max_output_tokens=100,
    use_cache=False,
)


class Verdict(BaseModel):
    sector: str


class Scripted:
    def __init__(self, name: str, steps: list[ProviderResponse | Exception]) -> None:
        self.name = name
        self.steps = steps
        self.calls = 0

    def complete(
        self, _model: ModelConfig, _request: LLMRequest, _schema: dict[str, object], /
    ) -> ProviderResponse:
        self.calls += 1
        step = self.steps.pop(0)
        if isinstance(step, Exception):
            raise step
        return step


def ok(prompt: int = 80, completion: int = 5) -> ProviderResponse:
    return ProviderResponse(
        text='{"sector": "energy"}', prompt_tokens=prompt, completion_tokens=completion
    )


def model(name: str, **limits: int | str) -> ModelConfig:
    return ModelConfig.model_validate({"provider": name, "model": f"{name}-m", **limits})


@pytest.fixture(autouse=True)
def frozen(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(clock, "utc_now", lambda: NOW)


def gateway(database: Database, *links: ChainLink) -> Gateway:
    return Gateway({LLMTask.CLASSIFICATION: list(links)}, database.session_factory)


def outcomes(session: Session) -> list[tuple[str, str, str | None]]:
    rows = session.scalars(select(LLMCall).order_by(LLMCall.created_at, LLMCall.chain_position))
    return [(row.provider, row.outcome, row.error_message) for row in rows]


def test_estimate_counts_text_and_the_answer() -> None:
    assert estimate_tokens(REQUEST) == 104 + 100


def test_backoff_doubles_up_to_fifteen_minutes() -> None:
    assert [backoff_seconds(n) for n in (0, 1, 2, 5, 6)] == [30, 60, 120, 900, 900]


@pytest.mark.parametrize(
    ("error", "failures", "pause"),
    [
        (RateLimitedError(retry_after=12), 3, 12),
        (RateLimitedError(), 1, 60),
        (ProviderTimeoutError("slow"), 0, 30),
        (ProviderUnavailableError("down", 503), 2, 120),
        (ProviderRejectedError("bad key", 401), 0, 3600),
        (ProviderRejectedError("no plan", 402), 4, 3600),
        (ProviderRejectedError("too long", 413), 0, None),
    ],
)
def test_pause_follows_the_failure_table(
    error: ProviderError, failures: int, pause: float | None
) -> None:
    assert pause_for(error, failures) == pause


def test_a_429_moves_to_the_next_link_and_pauses_the_first(
    migrated_database: Database, db_session: Session
) -> None:
    first = Scripted("alpha", [RateLimitedError(retry_after=40)])
    second = Scripted("beta", [ok()])
    chain = gateway(
        migrated_database, ChainLink(first, model("alpha")), ChainLink(second, model("beta"))
    )

    assert chain.complete(REQUEST, Verdict).provider == "beta"
    state = db_session.scalars(
        select(LLMProviderState).where(LLMProviderState.provider == "alpha")
    ).one()
    assert state.cooldown_until == NOW + timedelta(seconds=40)
    assert state.consecutive_failures == 1

    again = Scripted("beta", [ok()])
    later = gateway(
        migrated_database, ChainLink(first, model("alpha")), ChainLink(again, model("beta"))
    )
    assert later.complete(REQUEST, Verdict).provider == "beta"
    assert first.calls == 1
    assert (
        "alpha",
        "skipped_limit",
        f"paused until {(NOW + timedelta(seconds=40)).isoformat()}",
    ) in outcomes(db_session)


def test_success_clears_the_pause(
    migrated_database: Database, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    adapter = Scripted("alpha", [ProviderTimeoutError("slow"), ok()])
    link = ChainLink(adapter, model("alpha"))
    with pytest.raises(AllProvidersFailedError):
        gateway(migrated_database, link).complete(REQUEST, Verdict)

    monkeypatch.setattr(clock, "utc_now", lambda: NOW + timedelta(seconds=31))
    gateway(migrated_database, link).complete(REQUEST, Verdict)

    state = db_session.scalars(select(LLMProviderState)).one()
    assert (state.consecutive_failures, state.cooldown_until, state.last_error) == (0, None, None)


def test_an_exhausted_minute_limit_skips_the_link(
    migrated_database: Database, db_session: Session
) -> None:
    limited = Scripted("alpha", [ok(), ok()])
    backup = Scripted("beta", [ok()])
    links = (
        ChainLink(limited, model("alpha", requests_per_minute=1)),
        ChainLink(backup, model("beta")),
    )

    assert gateway(migrated_database, *links).complete(REQUEST, Verdict).provider == "alpha"
    assert gateway(migrated_database, *links).complete(REQUEST, Verdict).provider == "beta"

    assert limited.calls == 1
    assert ("alpha", "skipped_limit", "minute request limit 1 reached") in outcomes(db_session)


def test_token_limits_use_the_estimate_and_then_the_real_usage(
    migrated_database: Database, db_session: Session
) -> None:
    adapter = Scripted("alpha", [ok(prompt=90, completion=10)])
    link = ChainLink(adapter, model("alpha", tokens_per_minute=300))

    gateway(migrated_database, link).complete(REQUEST, Verdict)

    windows = {
        row.window_kind: (row.requests, row.tokens)
        for row in db_session.scalars(select(LLMUsageWindow))
    }
    assert windows == {"minute": (1, 100), "day": (1, 100)}
    with pytest.raises(AllProvidersFailedError):
        gateway(migrated_database, link).complete(REQUEST, Verdict)
    assert outcomes(db_session)[-1][2] == "minute token limit 300 reached"


def test_a_usage_group_shares_one_daily_counter(
    migrated_database: Database, db_session: Session
) -> None:
    first = Scripted("router", [ok()])
    second = Scripted("router", [ok()])
    shared = {"requests_per_day": 1, "usage_group": "free"}
    one = ChainLink(
        first, ModelConfig.model_validate({"provider": "router", "model": "a", **shared})
    )
    two = ChainLink(
        second, ModelConfig.model_validate({"provider": "router", "model": "b", **shared})
    )

    gateway(migrated_database, one).complete(REQUEST, Verdict)
    with pytest.raises(AllProvidersFailedError):
        gateway(migrated_database, two).complete(REQUEST, Verdict)

    assert second.calls == 0
    day = db_session.scalars(
        select(LLMUsageWindow).where(LLMUsageWindow.window_kind == "day")
    ).one()
    assert (day.model, day.window_start) == ("free", NOW.replace(hour=0, minute=0, second=0))


def test_a_request_larger_than_the_window_is_skipped(
    migrated_database: Database, db_session: Session
) -> None:
    small = Scripted("alpha", [])
    big = Scripted("beta", [ok()])
    links = (
        ChainLink(small, model("alpha", context_window=150)),
        ChainLink(big, model("beta")),
    )

    assert gateway(migrated_database, *links).complete(REQUEST, Verdict).provider == "beta"
    assert outcomes(db_session)[0] == (
        "alpha",
        "skipped_limit",
        "request of about 204 tokens does not fit the context window",
    )


def test_a_bad_key_pauses_for_an_hour_and_keeps_the_reason(
    migrated_database: Database, db_session: Session
) -> None:
    adapter = Scripted("alpha", [ProviderRejectedError("HTTP 401: invalid key", 401)])

    with pytest.raises(AllProvidersFailedError):
        gateway(migrated_database, ChainLink(adapter, model("alpha"))).complete(REQUEST, Verdict)

    state = db_session.scalars(select(LLMProviderState)).one()
    assert state.cooldown_until == NOW + timedelta(hours=1)
    assert state.last_error == "HTTP 401: invalid key"
