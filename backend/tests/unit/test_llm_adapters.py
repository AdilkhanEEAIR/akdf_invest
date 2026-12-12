import json
from pathlib import Path

import httpx2
import pytest

from app.core.db import Database
from app.modules.ai.adapters.gemini import GeminiAdapter
from app.modules.ai.config import load_llm_config
from app.modules.ai.factory import live_gateway
from app.modules.ai.types import (
    LLMRequest,
    LLMTask,
    ModelConfig,
    ProviderRejectedError,
    ProviderTimeoutError,
    ProviderUnavailableError,
    RateLimitedError,
)

CONFIG_PATH = Path(__file__).resolve().parents[2] / "config" / "llm.toml"
MODEL = ModelConfig(provider="gemini", model="gemini-3.5-flash-lite")
REQUEST = LLMRequest(
    task=LLMTask.CLASSIFICATION,
    prompt_version="v1",
    system="Classify the project.",
    user="A dairy plant in Chui.",
    max_output_tokens=300,
)
SCHEMA: dict[str, object] = {"type": "object", "properties": {"sector": {"type": "string"}}}


def adapter_with(handler: httpx2.MockTransport, structured: str = "json_schema") -> GeminiAdapter:
    return GeminiAdapter(
        "https://example.test/v1beta/openai",
        "test-key",
        structured_output=structured,
        client=httpx2.Client(transport=handler),
    )


def test_a_recorded_answer_is_parsed_with_usage() -> None:
    seen: list[httpx2.Request] = []

    def handle(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return httpx2.Response(
            200,
            json={
                "choices": [{"message": {"content": '{"sector": "agro_industry"}'}}],
                "usage": {"prompt_tokens": 120, "completion_tokens": 8},
            },
        )

    response = adapter_with(httpx2.MockTransport(handle)).complete(MODEL, REQUEST, SCHEMA)

    body = json.loads(seen[0].content)
    assert response.text == '{"sector": "agro_industry"}'
    assert (response.prompt_tokens, response.completion_tokens) == (120, 8)
    assert str(seen[0].url) == "https://example.test/v1beta/openai/chat/completions"
    assert seen[0].headers["authorization"] == "Bearer test-key"
    assert body["model"] == "gemini-3.5-flash-lite"
    assert body["response_format"]["json_schema"]["schema"] == SCHEMA
    assert body["max_tokens"] == 300


def test_json_object_mode_puts_the_schema_into_the_instruction() -> None:
    seen: list[httpx2.Request] = []

    def handle(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return httpx2.Response(200, json={"choices": [{"message": {"content": "{}"}}]})

    adapter_with(httpx2.MockTransport(handle), "json_object").complete(MODEL, REQUEST, SCHEMA)

    body = json.loads(seen[0].content)
    assert body["response_format"] == {"type": "json_object"}
    assert '"sector"' in body["messages"][0]["content"]


@pytest.mark.parametrize(
    ("status", "error", "code"),
    [
        (429, RateLimitedError, 429),
        (401, ProviderRejectedError, 401),
        (402, ProviderRejectedError, 402),
        (400, ProviderRejectedError, 400),
        (503, ProviderUnavailableError, 503),
    ],
)
def test_provider_errors_are_translated(status: int, error: type[Exception], code: int) -> None:
    transport = httpx2.MockTransport(
        lambda _request: httpx2.Response(status, headers={"retry-after": "12"}, text="nope")
    )

    with pytest.raises(error) as raised:
        adapter_with(transport).complete(MODEL, REQUEST, SCHEMA)

    assert getattr(raised.value, "status_code", None) == code
    if isinstance(raised.value, RateLimitedError):
        assert raised.value.retry_after == 12


def test_timeouts_and_broken_bodies_are_reported() -> None:
    def timeout(request: httpx2.Request) -> httpx2.Response:
        raise httpx2.ReadTimeout("slow", request=request)

    broken = httpx2.MockTransport(lambda _request: httpx2.Response(200, json={"choices": []}))

    with pytest.raises(ProviderTimeoutError):
        adapter_with(httpx2.MockTransport(timeout)).complete(MODEL, REQUEST, SCHEMA)
    with pytest.raises(ProviderUnavailableError):
        adapter_with(broken).complete(MODEL, REQUEST, SCHEMA)


def test_the_config_file_is_consistent() -> None:
    config = load_llm_config(CONFIG_PATH)

    assert set(config.routing) == set(LLMTask)
    assert config.routing[LLMTask.EXTRACTION][0] == "gemini/gemini-4-hydrogen"
    assert not config.providers["mistral"].enabled
    assert not config.providers["cerebras"].enabled
    assert config.model("groq/openai/gpt-oss-20b").tokens_per_minute == 8000


def test_providers_without_a_key_are_left_out(migrated_database: Database) -> None:
    config = load_llm_config(CONFIG_PATH)
    journal = migrated_database.session_factory

    empty = live_gateway(config, {}, journal, 10)
    gemini = live_gateway(config, {"GEMINI_API_KEY": "key", "MISTRAL_API_KEY": "key"}, journal, 10)

    assert all(chain == [] for chain in empty.chains.values())
    assert [link.model.model for link in gemini.chains[LLMTask.EXTRACTION]] == [
        "gemini-4-hydrogen",
        "gemini-3.8-flash",
    ]
    assert [link.model.model for link in gemini.chains[LLMTask.CLASSIFICATION]] == [
        "gemini-3.5-flash-lite"
    ]
