import json
import re

import httpx2

from app.modules.ai.types import (
    LLMRequest,
    ModelConfig,
    OutputTruncatedError,
    ProviderRejectedError,
    ProviderResponse,
    ProviderTimeoutError,
    ProviderUnavailableError,
    RateLimitedError,
)

TOO_MANY_REQUESTS = 429
FIRST_ERROR_STATUS = 400
UNAUTHORIZED_STATUSES = frozenset({401, 402, 403})
CLIENT_ERROR_STATUSES = frozenset({400, 404, 413, 422})
CODE_FENCE = re.compile(r"^```[a-zA-Z]*\s*\n?(.*?)\n?```$", re.DOTALL)


def _seconds(value: str | None) -> float | None:
    try:
        return float(value) if value is not None else None
    except ValueError:
        return None


def _text_of(content: object) -> str | None:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = [
            part["text"]
            for part in content
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        ]
        return "".join(parts) if parts else None
    return None


def _unfenced(text: str) -> str:
    stripped = text.strip()
    match = CODE_FENCE.match(stripped)
    return match.group(1).strip() if match else stripped


def _content(body: object) -> tuple[str, dict[str, object]]:
    if not isinstance(body, dict):
        raise TypeError
    choice = body["choices"][0]
    usage = body.get("usage")
    text = _text_of(choice["message"].get("content"))
    if choice.get("finish_reason") == "length":
        message = "output cut by the token limit"
        raise OutputTruncatedError(message)
    if not text:
        raise KeyError("content")
    return _unfenced(text), usage if isinstance(usage, dict) else {}


def _token_count(usage: dict[str, object], name: str) -> int | None:
    value = usage.get(name)
    return value if isinstance(value, int) else None


def _error_text(response: httpx2.Response) -> str:
    return f"HTTP {response.status_code}: {response.text[:300]}"


class OpenAICompatibleAdapter:
    name = "openai_compatible"

    def __init__(
        self,
        base_url: str,
        api_key: str,
        *,
        structured_output: str = "json_object",
        timeout_seconds: float = 60,
        client: httpx2.Client | None = None,
    ) -> None:
        self.base_url = base_url if base_url.endswith("/") else f"{base_url}/"
        self.api_key = api_key
        self.structured_output = structured_output
        self.client = client or httpx2.Client(timeout=timeout_seconds)

    def retry_after(self, response: httpx2.Response) -> float | None:
        return _seconds(response.headers.get("retry-after"))

    def headers(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"}

    def mode(self, model: ModelConfig) -> str:
        return model.structured_output or self.structured_output

    def reasoning(self, effort: str) -> dict[str, object]:
        return {"reasoning_effort": effort}

    def response_format(self, mode: str, json_schema: dict[str, object]) -> dict[str, object]:
        if mode == "json_schema":
            return {
                "type": "json_schema",
                "json_schema": {"name": "result", "schema": json_schema, "strict": False},
            }
        return {"type": "json_object"}

    def payload(
        self, model: ModelConfig, request: LLMRequest, json_schema: dict[str, object]
    ) -> dict[str, object]:
        system = request.system
        mode = self.mode(model)
        if mode != "json_schema":
            schema_text = json.dumps(json_schema)
            system = f"{system}\n\nReturn only JSON that matches this schema: {schema_text}"
        body: dict[str, object] = {
            "model": model.model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": request.user},
            ],
            "temperature": request.temperature,
            "max_tokens": request.max_output_tokens,
            "response_format": self.response_format(mode, json_schema),
        }
        if model.reasoning_effort is not None:
            body.update(self.reasoning(model.reasoning_effort))
        return body

    def _raise_for(self, response: httpx2.Response) -> None:
        status = response.status_code
        if status == TOO_MANY_REQUESTS:
            raise RateLimitedError(retry_after=self.retry_after(response))
        if status in UNAUTHORIZED_STATUSES or status in CLIENT_ERROR_STATUSES:
            raise ProviderRejectedError(_error_text(response), status)
        if status >= FIRST_ERROR_STATUS:
            raise ProviderUnavailableError(_error_text(response), status)

    def complete(
        self, model: ModelConfig, request: LLMRequest, json_schema: dict[str, object], /
    ) -> ProviderResponse:
        try:
            response = self.client.post(
                f"{self.base_url}chat/completions",
                headers=self.headers(),
                json=self.payload(model, request, json_schema),
                timeout=model.timeout_seconds or httpx2.USE_CLIENT_DEFAULT,
            )
        except httpx2.TimeoutException as error:
            raise ProviderTimeoutError(str(error) or "timeout") from error
        except httpx2.TransportError as error:
            raise ProviderUnavailableError(str(error) or "network error") from error
        self._raise_for(response)
        try:
            text, usage = _content(response.json())
        except (ValueError, KeyError, IndexError, TypeError) as error:
            message = "unexpected response format"
            raise ProviderUnavailableError(message) from error
        return ProviderResponse(
            text=text,
            prompt_tokens=_token_count(usage, "prompt_tokens"),
            completion_tokens=_token_count(usage, "completion_tokens"),
        )
