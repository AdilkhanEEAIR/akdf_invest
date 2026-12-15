import tomllib
from pathlib import Path

from pydantic import BaseModel, ConfigDict, model_validator

from app.modules.ai.types import LLMTask, ModelConfig, ReasoningEffort, StructuredOutput


class ProviderSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    base_url: str
    key_env: str
    enabled: bool
    structured_output: StructuredOutput = "json_object"


class ModelSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: str
    model: str
    context_window: int
    requests_per_minute: int | None = None
    requests_per_day: int | None = None
    tokens_per_minute: int | None = None
    tokens_per_day: int | None = None
    usage_group: str | None = None
    structured_output: StructuredOutput | None = None
    reasoning_effort: ReasoningEffort | None = None
    timeout_seconds: float | None = None

    @property
    def reference(self) -> str:
        return f"{self.provider}/{self.model}"

    def to_model_config(self) -> ModelConfig:
        return ModelConfig.model_validate(self.model_dump())


class LLMConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    providers: dict[str, ProviderSettings]
    models: list[ModelSettings]
    routing: dict[LLMTask, list[str]]

    @model_validator(mode="after")
    def _references_exist(self) -> "LLMConfig":
        known = {model.reference for model in self.models}
        for model in self.models:
            if model.provider not in self.providers:
                msg = f"unknown provider {model.provider}"
                raise ValueError(msg)
        for task, chain in self.routing.items():
            missing = [reference for reference in chain if reference not in known]
            if missing:
                msg = f"routing for {task} names unknown models: {missing}"
                raise ValueError(msg)
        return self

    def model(self, reference: str) -> ModelSettings:
        return next(model for model in self.models if model.reference == reference)


def load_llm_config(path: Path) -> LLMConfig:
    with path.open("rb") as file:
        return LLMConfig.model_validate(tomllib.load(file))
