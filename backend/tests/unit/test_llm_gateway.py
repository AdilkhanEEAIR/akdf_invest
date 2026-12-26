from pathlib import Path

import pytest
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import Database
from app.modules.ai.adapters.stub import StubAdapter, input_hash
from app.modules.ai.models import LLMCall, LLMProviderState
from app.modules.ai.public import ChainLink, Gateway, LLMRequest, LLMTask, ModelConfig
from app.modules.ai.types import (
    AllProvidersFailedError,
    OutputTruncatedError,
    ProviderResponse,
    ProviderTimeoutError,
    RateLimitedError,
)
from app.modules.ai.types import LLMRequest as Request


class Answer(BaseModel):
    answer: str = Field(min_length=2)
    score: int = Field(ge=0, le=10)


Step = ProviderResponse | Exception


class ScriptedAdapter:
    def __init__(self, name: str, steps: list[Step]) -> None:
        self.name = name
        self.steps = list(steps)
        self.requests: list[Request] = []

    def complete(
        self, _model: ModelConfig, request: Request, _json_schema: dict[str, object], /
    ) -> ProviderResponse:
        self.requests.append(request)
        step = self.steps.pop(0)
        if isinstance(step, Exception):
            raise step
        return step


REQUEST = LLMRequest(
    task=LLMTask.ASSISTANT,
    prompt_version="v1",
    system="Answer in JSON.",
    user="What does the fund finance?",
    max_output_tokens=200,
)


def reply(text: str) -> ProviderResponse:
    return ProviderResponse(text=text, prompt_tokens=50, completion_tokens=10)


def link(adapter: ScriptedAdapter) -> ChainLink:
    return ChainLink(adapter, ModelConfig(provider=adapter.name, model=f"{adapter.name}-model"))


def calls(session: Session) -> list[tuple[str, str, int, int]]:
    rows = session.scalars(select(LLMCall).order_by(LLMCall.created_at, LLMCall.id))
    return [(row.provider, row.outcome, row.attempt, row.chain_position) for row in rows]


@pytest.fixture
def journal(migrated_database: Database) -> Database:
    return migrated_database


def test_a_valid_answer_is_returned_and_logged(journal: Database, db_session: Session) -> None:
    adapter = ScriptedAdapter("alpha", [reply('{"answer": "Equity", "score": 7}')])

    result = Gateway({LLMTask.ASSISTANT: [link(adapter)]}, journal.session_factory).complete(
        REQUEST, Answer
    )

    assert result.data == Answer(answer="Equity", score=7)
    assert (result.provider, result.model, result.cached) == ("alpha", "alpha-model", False)
    assert calls(db_session) == [("alpha", "success", 1, 1)]
    stored = db_session.scalars(select(LLMCall)).one()
    assert (stored.prompt_tokens, stored.completion_tokens, stored.task) == (50, 10, "assistant")


def test_an_invalid_answer_is_retried_with_the_validation_error(
    journal: Database, db_session: Session
) -> None:
    adapter = ScriptedAdapter(
        "alpha",
        [reply('{"answer": "Equity", "score": 70}'), reply('{"answer": "Equity", "score": 7}')],
    )

    result = Gateway({LLMTask.ASSISTANT: [link(adapter)]}, journal.session_factory).complete(
        REQUEST, Answer
    )

    assert result.data.score == 7
    assert calls(db_session) == [("alpha", "invalid_output", 1, 1), ("alpha", "success", 2, 1)]
    assert "score" in adapter.requests[1].user
    assert '"score": 70' in adapter.requests[1].user


def test_three_invalid_answers_move_on_to_the_next_provider(
    journal: Database, db_session: Session
) -> None:
    broken = ScriptedAdapter("alpha", [reply("not json"), reply("{}"), reply('{"answer": "x"}')])
    backup = ScriptedAdapter("beta", [reply('{"answer": "Equity", "score": 3}')])

    result = Gateway(
        {LLMTask.ASSISTANT: [link(broken), link(backup)]}, journal.session_factory
    ).complete(REQUEST, Answer)

    assert result.provider == "beta"
    assert calls(db_session) == [
        ("alpha", "invalid_output", 1, 1),
        ("alpha", "invalid_output", 2, 1),
        ("alpha", "invalid_output", 3, 1),
        ("beta", "success", 1, 2),
    ]


def test_a_cut_answer_moves_on_at_once_without_a_pause(
    journal: Database, db_session: Session
) -> None:
    cut = ScriptedAdapter("alpha", [OutputTruncatedError("output cut by the token limit")])
    backup = ScriptedAdapter("beta", [reply('{"answer": "Equity", "score": 3}')])

    result = Gateway(
        {LLMTask.ASSISTANT: [link(cut), link(backup)]}, journal.session_factory
    ).complete(REQUEST, Answer)

    assert result.provider == "beta"
    assert calls(db_session) == [("alpha", "invalid_output", 1, 1), ("beta", "success", 1, 2)]
    state = db_session.scalars(
        select(LLMProviderState).where(LLMProviderState.model == "alpha-model")
    ).one()
    assert (state.cooldown_until, state.consecutive_failures) == (None, 0)


def test_provider_errors_fall_through_and_all_failures_raise(
    journal: Database, db_session: Session
) -> None:
    limited = ScriptedAdapter("alpha", [RateLimitedError(retry_after=30)])
    slow = ScriptedAdapter("beta", [ProviderTimeoutError("timed out")])

    with pytest.raises(AllProvidersFailedError):
        Gateway({LLMTask.ASSISTANT: [link(limited), link(slow)]}, journal.session_factory).complete(
            REQUEST, Answer
        )

    assert calls(db_session) == [("alpha", "rate_limited", 1, 1), ("beta", "timeout", 1, 2)]
    errors = [row.error_message for row in db_session.scalars(select(LLMCall))]
    assert errors == ["rate limited, retry after 30", "timed out"]


def test_the_stub_reads_a_matching_answer_or_the_default(tmp_path: Path) -> None:
    folder = tmp_path / "assistant"
    folder.mkdir()
    (folder / "default.json").write_text('{"answer": "default"}', encoding="utf-8")
    (folder / f"{input_hash(REQUEST)}.json").write_text('{"answer": "exact"}', encoding="utf-8")
    other = REQUEST.model_copy(update={"user": "Something else"})
    model = ModelConfig(provider="stub", model="stub")

    stub = StubAdapter(tmp_path)

    assert stub.complete(model, REQUEST, {}).text == '{"answer": "exact"}'
    assert stub.complete(model, other, {}).text == '{"answer": "default"}'


def test_the_bundled_stub_answers_the_assistant_task(journal: Database) -> None:
    class Short(BaseModel):
        answer: str

    gateway = Gateway(
        {LLMTask.ASSISTANT: [ChainLink(StubAdapter(), ModelConfig(provider="stub", model="stub"))]},
        journal.session_factory,
    )

    assert gateway.complete(REQUEST, Short).data.answer.startswith("Это заготовленный ответ")
