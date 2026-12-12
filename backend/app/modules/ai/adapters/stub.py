import hashlib
from pathlib import Path

from app.modules.ai.types import (
    LLMRequest,
    ModelConfig,
    ProviderResponse,
    ProviderUnavailableError,
)

STUB_DIR = Path(__file__).resolve().parents[4] / "demo" / "stub_responses"


def input_hash(request: LLMRequest) -> str:
    return hashlib.sha256(request.user.encode()).hexdigest()


class StubAdapter:
    name = "stub"

    def __init__(self, root: Path = STUB_DIR) -> None:
        self.root = root

    def complete(
        self, model: ModelConfig, request: LLMRequest, _json_schema: dict[str, object], /
    ) -> ProviderResponse:
        folder = self.root / request.task.value
        for candidate in (folder / f"{input_hash(request)}.json", folder / "default.json"):
            if candidate.exists():
                return ProviderResponse(text=candidate.read_text(encoding="utf-8"))
        message = f"no stub response for {request.task.value} ({model.model})"
        raise ProviderUnavailableError(message)
