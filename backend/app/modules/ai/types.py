from enum import StrEnum
from typing import Literal, Protocol
from uuid import UUID

from pydantic import BaseModel, ConfigDict

StructuredOutput = Literal["json_schema", "json_object"]
ReasoningEffort = Literal["none", "low", "medium", "high"]


class LLMTask(StrEnum):
    EXTRACTION = "extraction"
    CLASSIFICATION = "classification"
    COMPARISON = "comparison"
    SUMMARY = "summary"
    ASSISTANT = "assistant"
    MODEL_ROWS = "model_rows"
    PLAN_SECTIONS = "plan_sections"
    CONCLUSION_DRAFT = "conclusion_draft"
    MEETING_NOTES = "meeting_notes"
    PROJECT_QUESTION = "project_question"
    STATEMENT_COLUMNS = "statement_columns"


class LLMRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    task: LLMTask
    prompt_version: str
    system: str
    user: str
    max_output_tokens: int
    temperature: float = 0.0
    application_id: UUID | None = None
    use_cache: bool = True


class LLMResult[T: BaseModel](BaseModel):
    data: T
    provider: str
    model: str
    cached: bool
    prompt_tokens: int | None
    completion_tokens: int | None


class ModelConfig(BaseModel):
    model_config = ConfigDict(frozen=True)

    provider: str
    model: str
    context_window: int = 128_000
    requests_per_minute: int | None = None
    requests_per_day: int | None = None
    tokens_per_minute: int | None = None
    tokens_per_day: int | None = None
    usage_group: str | None = None
    structured_output: StructuredOutput | None = None
    reasoning_effort: ReasoningEffort | None = None
    timeout_seconds: float | None = None


class ProviderResponse(BaseModel):
    text: str
    prompt_tokens: int | None = None
    completion_tokens: int | None = None


class ProviderAdapter(Protocol):
    name: str

    def complete(
        self, model: ModelConfig, request: LLMRequest, json_schema: dict[str, object], /
    ) -> ProviderResponse: ...


class LLMGateway(Protocol):
    def complete[T: BaseModel](self, request: LLMRequest, schema: type[T]) -> LLMResult[T]: ...


class ProviderError(Exception):
    outcome = "provider_error"

    def __init__(self, message: str = "", status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


class RateLimitedError(ProviderError):
    outcome = "rate_limited"

    def __init__(self, retry_after: float | None = None) -> None:
        super().__init__(f"rate limited, retry after {retry_after}", 429)
        self.retry_after = retry_after


class ProviderTimeoutError(ProviderError):
    outcome = "timeout"


class ProviderUnavailableError(ProviderError):
    outcome = "provider_error"


class ProviderRejectedError(ProviderError):
    outcome = "provider_error"


class OutputTruncatedError(ProviderError):
    outcome = "invalid_output"


class AllProvidersFailedError(Exception):
    pass
