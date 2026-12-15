import json
from pathlib import Path

import httpx2
import pytest

from app.core.db import Database
from app.modules.ai.adapters.cerebras import CerebrasAdapter
from app.modules.ai.adapters.gemini import GeminiAdapter
from app.modules.ai.adapters.groq import GroqAdapter, parse_duration
from app.modules.ai.adapters.mistral import MistralAdapter
from app.modules.ai.adapters.openrouter import OpenRouterAdapter
from app.modules.ai.config import load_llm_config
from app.modules.ai.factory import live_gateway
from app.modules.ai.types import (
    LLMRequest,
    LLMTask,
    ModelConfig,
    OutputTruncatedError,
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


def answer(message: dict[str, object], finish: str = "stop") -> httpx2.MockTransport:
    return httpx2.MockTransport(
        lambda _request: httpx2.Response(
            200, json={"choices": [{"message": message, "finish_reason": finish}]}
        )
    )


def test_model_settings_choose_the_schema_mode_reasoning_and_timeout() -> None:
    seen: list[httpx2.Request] = []

    def handle(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return httpx2.Response(200, json={"choices": [{"message": {"content": "{}"}}]})

    tuned = MODEL.model_copy(
        update={
            "structured_output": "json_schema",
            "reasoning_effort": "low",
            "timeout_seconds": 90,
        }
    )
    adapter = adapter_with(httpx2.MockTransport(handle), "json_object")
    adapter.complete(tuned, REQUEST, SCHEMA)
    adapter.complete(MODEL, REQUEST, SCHEMA)

    tuned_body, plain_body = (json.loads(request.content) for request in seen)
    assert tuned_body["response_format"]["type"] == "json_schema"
    assert tuned_body["reasoning_effort"] == "low"
    assert seen[0].extensions["timeout"]["read"] == 90
    assert plain_body["response_format"] == {"type": "json_object"}
    assert "reasoning_effort" not in plain_body


def test_openrouter_sends_reasoning_as_an_object() -> None:
    seen: list[httpx2.Request] = []

    def handle(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return httpx2.Response(200, json={"choices": [{"message": {"content": "{}"}}]})

    adapter = OpenRouterAdapter(
        "https://example.test/api/v1",
        "key",
        client=httpx2.Client(transport=httpx2.MockTransport(handle)),
    )
    adapter.complete(MODEL.model_copy(update={"reasoning_effort": "low"}), REQUEST, SCHEMA)

    body = json.loads(seen[0].content)
    assert body["reasoning"] == {"effort": "low"}
    assert "reasoning_effort" not in body


def test_answers_in_parts_or_fences_are_unwrapped() -> None:
    parts = answer({"content": [{"type": "text", "text": '{"sector": '}, {"text": '"energy"}'}]})
    fenced = answer({"content": '```json\n{"sector": "energy"}\n```'})

    assert adapter_with(parts).complete(MODEL, REQUEST, SCHEMA).text == '{"sector": "energy"}'
    assert adapter_with(fenced).complete(MODEL, REQUEST, SCHEMA).text == '{"sector": "energy"}'


def test_cut_and_empty_answers_are_told_apart() -> None:
    cut = answer({"content": None, "reasoning": "thinking"}, "length")
    cut_json = answer({"content": '{"sector": "ene'}, "length")
    empty = answer({"role": "assistant"})

    with pytest.raises(OutputTruncatedError):
        adapter_with(cut).complete(MODEL, REQUEST, SCHEMA)
    with pytest.raises(OutputTruncatedError):
        adapter_with(cut_json).complete(MODEL, REQUEST, SCHEMA)
    with pytest.raises(ProviderUnavailableError):
        adapter_with(empty).complete(MODEL, REQUEST, SCHEMA)


def test_the_config_file_is_consistent() -> None:
    config = load_llm_config(CONFIG_PATH)

    assert set(config.routing) == set(LLMTask)
    assert config.routing[LLMTask.EXTRACTION][0] == "groq/openai/gpt-oss-120b"
    assert config.routing[LLMTask.SUMMARY] == config.routing[LLMTask.EXTRACTION]
    assert "openrouter/nvidia/nemotron-3.5-super-vl:free" not in config.routing[LLMTask.SUMMARY]
    fast = config.model("groq/openai/gpt-oss-120b")
    assert (fast.structured_output, fast.reasoning_effort) == ("json_schema", "low")
    assert config.model("gemini/gemini-4-hydrogen").timeout_seconds == 90
    assert not config.providers["mistral"].enabled
    assert not config.providers["cerebras"].enabled
    assert config.model("groq/openai/gpt-oss-20b").tokens_per_minute == 8000


def test_providers_without_a_key_are_left_out(migrated_database: Database) -> None:
    config = load_llm_config(CONFIG_PATH)
    journal = migrated_database.session_factory

    empty = live_gateway(config, {}, journal)
    gemini = live_gateway(config, {"GEMINI_API_KEY": "key", "MISTRAL_API_KEY": "key"}, journal)

    assert all(chain == [] for chain in empty.chains.values())
    assert [link.model.model for link in gemini.chains[LLMTask.EXTRACTION]] == [
        "gemini-3.5-flash-lite",
        "gemini-4-hydrogen",
        "gemini-3.8-flash",
    ]
    assert [link.model.model for link in gemini.chains[LLMTask.CLASSIFICATION]] == [
        "gemini-3.5-flash-lite"
    ]


def test_all_keys_fill_the_chains_in_routing_order(migrated_database: Database) -> None:
    config = load_llm_config(CONFIG_PATH)
    keys = dict.fromkeys(
        (
            "GEMINI_API_KEY",
            "GROQ_API_KEY",
            "OPENROUTER_API_KEY",
            "CEREBRAS_API_KEY",
            "MISTRAL_API_KEY",
        ),
        "key",
    )

    gateway = live_gateway(config, keys, migrated_database.session_factory)

    chain = gateway.chains[LLMTask.CLASSIFICATION]
    assert [(link.adapter.name, link.model.model) for link in chain] == [
        ("groq", "openai/gpt-oss-20b"),
        ("groq", "qwen/qwen3.8-27b"),
        ("gemini", "gemini-3.5-flash-lite"),
        ("openrouter", "google/gemma-4-31b-it:free"),
    ]
    assistant = [link.model.model for link in gateway.chains[LLMTask.ASSISTANT]]
    assert assistant[:2] == ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]
    used = {link.adapter.name for links in gateway.chains.values() for link in links}
    assert "cerebras" not in used
    assert "mistral" not in used


def recorder(seen: list[httpx2.Request]) -> httpx2.MockTransport:
    def handle(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return httpx2.Response(200, json={"choices": [{"message": {"content": "{}"}}]})

    return httpx2.MockTransport(handle)


def test_openrouter_names_the_application() -> None:
    seen: list[httpx2.Request] = []
    adapter = OpenRouterAdapter(
        "https://example.test/api/v1", "key", client=httpx2.Client(transport=recorder(seen))
    )

    adapter.complete(MODEL, REQUEST, SCHEMA)

    assert seen[0].headers["x-title"] == "AKDF Invest prototype"
    assert seen[0].headers["authorization"] == "Bearer key"


def test_cerebras_sends_max_completion_tokens() -> None:
    seen: list[httpx2.Request] = []
    adapter = CerebrasAdapter(
        "https://example.test/v1", "key", client=httpx2.Client(transport=recorder(seen))
    )

    adapter.complete(MODEL, REQUEST, SCHEMA)

    body = json.loads(seen[0].content)
    assert body["max_completion_tokens"] == 300
    assert "max_tokens" not in body


def test_mistral_payment_required_is_a_rejection() -> None:
    transport = httpx2.MockTransport(lambda _request: httpx2.Response(402, text="no plan"))
    adapter = MistralAdapter(
        "https://example.test/v1", "key", client=httpx2.Client(transport=transport)
    )

    with pytest.raises(ProviderRejectedError) as raised:
        adapter.complete(MODEL, REQUEST, SCHEMA)

    assert raised.value.status_code == 402


@pytest.mark.parametrize(
    ("headers", "expected"),
    [
        ({"retry-after": "4"}, 4.0),
        ({"x-ratelimit-reset-requests": "2m59.56s", "x-ratelimit-reset-tokens": "7.66s"}, 179.56),
        ({"x-ratelimit-reset-tokens": "450ms"}, 0.45),
        ({"x-ratelimit-reset-tokens": "soon"}, None),
        ({}, None),
    ],
)
def test_groq_reads_the_wait_from_rate_limit_headers(
    headers: dict[str, str], expected: float | None
) -> None:
    transport = httpx2.MockTransport(lambda _request: httpx2.Response(429, headers=headers))
    adapter = GroqAdapter(
        "https://example.test/v1", "key", client=httpx2.Client(transport=transport)
    )

    with pytest.raises(RateLimitedError) as raised:
        adapter.complete(MODEL, REQUEST, SCHEMA)

    assert raised.value.retry_after == pytest.approx(expected)


def test_duration_parser_rejects_partial_matches() -> None:
    assert parse_duration("1h2m3s") == 3723
    assert parse_duration("3s and more") is None
