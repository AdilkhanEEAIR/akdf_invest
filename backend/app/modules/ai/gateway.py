import json
import time
from collections.abc import Mapping
from dataclasses import dataclass

from pydantic import BaseModel, ValidationError
from sqlalchemy.orm import Session, sessionmaker

from app.core.request_context import current_request_id
from app.modules.ai.cache import ResponseCache, cache_allowed, cache_key
from app.modules.ai.limits import UsageTracker, estimate_tokens
from app.modules.ai.models import CallOutcome, LLMCall
from app.modules.ai.types import (
    AllProvidersFailedError,
    LLMRequest,
    LLMResult,
    LLMTask,
    ModelConfig,
    ProviderAdapter,
    ProviderError,
    ProviderResponse,
)

VALIDATION_ATTEMPTS = 3
DEFAULT_CACHE_TTL_DAYS = 30


@dataclass(frozen=True)
class ChainLink:
    adapter: ProviderAdapter
    model: ModelConfig


@dataclass(frozen=True)
class CallRecord:
    outcome: CallOutcome
    attempt: int
    position: int
    duration_ms: int
    response: ProviderResponse | None = None
    error: str | None = None


def _retry_request(request: LLMRequest, answer: str, error: str) -> LLMRequest:
    note = (
        "\n\nYour previous answer did not match the JSON schema.\n"
        f"Validation error: {error}\nPrevious answer: {answer}\n"
        "Return only a JSON object that matches the schema."
    )
    return request.model_copy(update={"user": request.user + note})


def _parse[T: BaseModel](schema: type[T], text: str) -> T:
    return schema.model_validate(json.loads(text))


def _journal_text(error: ValueError) -> str:
    if isinstance(error, ValidationError):
        problems = error.errors(include_input=False, include_url=False, include_context=False)
        return "; ".join(
            f"{'.'.join(map(str, item['loc'])) or 'answer'}: {item['msg']}" for item in problems
        )
    return str(error)


class Gateway:
    def __init__(
        self,
        chains: Mapping[LLMTask, list[ChainLink]],
        journal: sessionmaker[Session],
        cache_ttl_days: int = DEFAULT_CACHE_TTL_DAYS,
    ) -> None:
        self.chains = chains
        self.journal = journal
        self.usage = UsageTracker(journal)
        self.cache = ResponseCache(journal, cache_ttl_days)

    def _record(self, request: LLMRequest, link: ChainLink, record: CallRecord) -> None:
        self._write(request, link.model, record)

    def _write(self, request: LLMRequest, model: ModelConfig, record: CallRecord) -> None:
        response = record.response
        with self.journal() as session:
            session.add(
                LLMCall(
                    request_id=current_request_id(),
                    application_id=request.application_id,
                    task=request.task,
                    provider=model.provider,
                    model=model.model,
                    outcome=record.outcome,
                    attempt=record.attempt,
                    chain_position=record.position,
                    prompt_tokens=response.prompt_tokens if response else None,
                    completion_tokens=response.completion_tokens if response else None,
                    duration_ms=record.duration_ms,
                    error_message=record.error[:500] if record.error else None,
                )
            )
            session.commit()

    def _try_link[T: BaseModel](
        self, request: LLMRequest, schema: type[T], link: ChainLink, position: int
    ) -> LLMResult[T] | None:
        json_schema = schema.model_json_schema()
        estimate = estimate_tokens(request)
        current = request
        for attempt in range(1, VALIDATION_ATTEMPTS + 1):
            started = time.monotonic()
            self.usage.reserve(link.model, estimate)
            try:
                response = link.adapter.complete(link.model, current, json_schema)
            except ProviderError as error:
                self.usage.failed(link.model, error)
                self._record(
                    request,
                    link,
                    CallRecord(
                        CallOutcome(error.outcome),
                        attempt,
                        position,
                        int((time.monotonic() - started) * 1000),
                        error=str(error),
                    ),
                )
                return None
            duration = int((time.monotonic() - started) * 1000)
            self.usage.settle(link.model, estimate, response)
            try:
                data = _parse(schema, response.text)
            except ValueError as error:
                self._record(
                    request,
                    link,
                    CallRecord(
                        CallOutcome.INVALID_OUTPUT,
                        attempt,
                        position,
                        duration,
                        response,
                        _journal_text(error),
                    ),
                )
                current = _retry_request(request, response.text, str(error))
                continue
            self.usage.succeeded(link.model)
            self._record(
                request,
                link,
                CallRecord(CallOutcome.SUCCESS, attempt, position, duration, response),
            )
            return LLMResult[T](
                data=data,
                provider=link.model.provider,
                model=link.model.model,
                cached=False,
                prompt_tokens=response.prompt_tokens,
                completion_tokens=response.completion_tokens,
            )
        return None

    def _cached[T: BaseModel](
        self, request: LLMRequest, schema: type[T], key: str
    ) -> LLMResult[T] | None:
        answer = self.cache.get(key)
        if answer is None:
            return None
        try:
            data = schema.model_validate(answer.response)
        except ValidationError:
            return None
        source = ModelConfig(provider=answer.provider, model=answer.model)
        self._write(request, source, CallRecord(CallOutcome.CACHE_HIT, 1, 0, 0))
        return LLMResult[T](
            data=data,
            provider=answer.provider,
            model=answer.model,
            cached=True,
            prompt_tokens=None,
            completion_tokens=None,
        )

    def complete[T: BaseModel](self, request: LLMRequest, schema: type[T]) -> LLMResult[T]:
        key = cache_key(request, schema) if cache_allowed(request) else None
        if key is not None:
            cached = self._cached(request, schema, key)
            if cached is not None:
                return cached
        result = self._run_chain(request, schema)
        if key is not None:
            self.cache.put(key, request.task, result.data, result.provider, result.model)
        return result

    def _run_chain[T: BaseModel](self, request: LLMRequest, schema: type[T]) -> LLMResult[T]:
        estimate = estimate_tokens(request)
        for position, link in enumerate(self.chains.get(request.task, []), start=1):
            reason = self.usage.blocked_reason(link.model, estimate)
            if reason is not None:
                self._record(
                    request,
                    link,
                    CallRecord(CallOutcome.SKIPPED_LIMIT, 1, position, 0, error=reason),
                )
                continue
            result = self._try_link(request, schema, link, position)
            if result is not None:
                return result
        message = f"all providers failed for {request.task.value}"
        raise AllProvidersFailedError(message)
