from datetime import UTC, datetime, timedelta

import pytest
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.db import Database
from app.modules.ai.cache import cache_key
from app.modules.ai.models import LLMCacheEntry, LLMCall
from app.modules.ai.public import ChainLink, Gateway, LLMRequest, LLMTask, ModelConfig
from app.modules.ai.types import ProviderResponse

NOW = datetime(2026, 12, 12, 9, 0, tzinfo=UTC)
REQUEST = LLMRequest(
    task=LLMTask.EXTRACTION,
    prompt_version="extraction-v1",
    system="Extract indicators.",
    user="Business plan text",
    max_output_tokens=500,
)


class Indicators(BaseModel):
    requested_amount: float | None


class Counting:
    name = "alpha"

    def __init__(self) -> None:
        self.calls = 0

    def complete(
        self, _model: ModelConfig, _request: LLMRequest, _schema: dict[str, object], /
    ) -> ProviderResponse:
        self.calls += 1
        return ProviderResponse(
            text='{"requested_amount": 520000}', prompt_tokens=9, completion_tokens=4
        )


@pytest.fixture(autouse=True)
def frozen(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(clock, "utc_now", lambda: NOW)


def build(database: Database, adapter: Counting, task: LLMTask = LLMTask.EXTRACTION) -> Gateway:
    link = ChainLink(adapter, ModelConfig(provider="alpha", model="alpha-m"))
    return Gateway({task: [link]}, database.session_factory, cache_ttl_days=30)


def test_a_repeated_request_is_answered_from_the_cache(
    migrated_database: Database, db_session: Session
) -> None:
    adapter = Counting()
    gateway = build(migrated_database, adapter)

    first = gateway.complete(REQUEST, Indicators)
    second = gateway.complete(REQUEST, Indicators)

    assert adapter.calls == 1
    assert (first.cached, second.cached) == (False, True)
    assert second.data == first.data
    assert (second.provider, second.model) == ("alpha", "alpha-m")
    outcomes = [row.outcome for row in db_session.scalars(select(LLMCall))]
    assert sorted(outcomes) == ["cache_hit", "success"]
    entry = db_session.scalars(select(LLMCacheEntry)).one()
    assert (entry.hit_count, entry.task, entry.expires_at) == (
        1,
        "extraction",
        NOW + timedelta(days=30),
    )
    assert entry.response == {"requested_amount": 520000.0}


def test_the_key_depends_on_prompt_version_and_schema() -> None:
    class Other(BaseModel):
        requested_amount: int | None

    newer = REQUEST.model_copy(update={"prompt_version": "extraction-v2"})

    assert cache_key(REQUEST, Indicators) == cache_key(REQUEST, Indicators)
    assert cache_key(REQUEST, Indicators) != cache_key(newer, Indicators)
    assert cache_key(REQUEST, Indicators) != cache_key(REQUEST, Other)


def test_bypass_flag_and_assistant_task_skip_the_cache(migrated_database: Database) -> None:
    adapter = Counting()
    gateway = build(migrated_database, adapter)
    fresh = REQUEST.model_copy(update={"use_cache": False})
    gateway.complete(fresh, Indicators)
    gateway.complete(fresh, Indicators)

    chat = Counting()
    assistant = build(migrated_database, chat, LLMTask.ASSISTANT)
    question = REQUEST.model_copy(update={"task": LLMTask.ASSISTANT})
    assistant.complete(question, Indicators)
    assistant.complete(question, Indicators)

    assert (adapter.calls, chat.calls) == (2, 2)


def test_an_expired_entry_is_refreshed(
    migrated_database: Database, monkeypatch: pytest.MonkeyPatch, db_session: Session
) -> None:
    adapter = Counting()
    gateway = build(migrated_database, adapter)
    gateway.complete(REQUEST, Indicators)

    monkeypatch.setattr(clock, "utc_now", lambda: NOW + timedelta(days=31))
    assert gateway.complete(REQUEST, Indicators).cached is False

    assert adapter.calls == 2
    entry = db_session.scalars(select(LLMCacheEntry)).one()
    assert entry.expires_at == NOW + timedelta(days=61)
