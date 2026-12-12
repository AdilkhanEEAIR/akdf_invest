from collections.abc import Mapping
from dataclasses import dataclass

from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.modules.ai.adapters.cerebras import CerebrasAdapter
from app.modules.ai.adapters.gemini import GeminiAdapter
from app.modules.ai.adapters.groq import GroqAdapter
from app.modules.ai.adapters.mistral import MistralAdapter
from app.modules.ai.adapters.openai_compatible import OpenAICompatibleAdapter
from app.modules.ai.adapters.openrouter import OpenRouterAdapter
from app.modules.ai.adapters.stub import StubAdapter
from app.modules.ai.config import LLMConfig, load_llm_config
from app.modules.ai.gateway import ChainLink, Gateway
from app.modules.ai.types import LLMTask, ModelConfig

ADAPTERS: dict[str, type[OpenAICompatibleAdapter]] = {
    "gemini": GeminiAdapter,
    "groq": GroqAdapter,
    "openrouter": OpenRouterAdapter,
    "cerebras": CerebrasAdapter,
    "mistral": MistralAdapter,
}


def stub_gateway(journal: sessionmaker[Session], cache_ttl_days: int = 30) -> Gateway:
    stub = ChainLink(StubAdapter(), ModelConfig(provider="stub", model="stub"))
    return Gateway({task: [stub] for task in LLMTask}, journal, cache_ttl_days)


def provider_keys(settings: Settings) -> dict[str, str | None]:
    secrets = {
        "GEMINI_API_KEY": settings.gemini_api_key,
        "GROQ_API_KEY": settings.groq_api_key,
        "OPENROUTER_API_KEY": settings.openrouter_api_key,
        "CEREBRAS_API_KEY": settings.cerebras_api_key,
        "MISTRAL_API_KEY": settings.mistral_api_key,
    }
    return {name: value.get_secret_value() if value else None for name, value in secrets.items()}


@dataclass(frozen=True)
class LiveOptions:
    timeout_seconds: float = 60
    cache_ttl_days: int = 30


def live_gateway(
    config: LLMConfig,
    keys: Mapping[str, str | None],
    journal: sessionmaker[Session],
    options: LiveOptions | None = None,
) -> Gateway:
    resolved = options or LiveOptions()
    adapters: dict[str, OpenAICompatibleAdapter] = {}
    for name, provider in config.providers.items():
        key = keys.get(provider.key_env)
        adapter_class = ADAPTERS.get(name)
        if provider.enabled and key and adapter_class is not None:
            adapters[name] = adapter_class(
                provider.base_url,
                key,
                structured_output=provider.structured_output,
                timeout_seconds=resolved.timeout_seconds,
            )
    chains = {
        task: [
            ChainLink(adapters[model.provider], model.to_model_config())
            for model in (config.model(reference) for reference in references)
            if model.provider in adapters
        ]
        for task, references in config.routing.items()
    }
    return Gateway(chains, journal, resolved.cache_ttl_days)


def build_gateway(settings: Settings, journal: sessionmaker[Session]) -> Gateway:
    if settings.llm_mode == "stub":
        return stub_gateway(journal, settings.llm_cache_ttl_days)
    return live_gateway(
        load_llm_config(settings.llm_config_path),
        provider_keys(settings),
        journal,
        LiveOptions(settings.llm_request_timeout_seconds, settings.llm_cache_ttl_days),
    )
