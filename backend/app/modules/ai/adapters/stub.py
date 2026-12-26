import hashlib
import json
import re
from pathlib import Path

from app.modules.ai.types import (
    LLMRequest,
    LLMTask,
    ModelConfig,
    ProviderResponse,
    ProviderUnavailableError,
)

STUB_DIR = Path(__file__).resolve().parents[4] / "demo" / "stub_responses"


HISTORY = re.compile(r"(?<=Conversation so far:\n).*(?=\n\nQuestion: )", re.DOTALL)
ARTICLE = re.compile(
    r"<articles>\n\[(?P<key>a\d+)\] [^\n]*\n(?P<answer>.*?)\n(?=\[a\d+\] |</articles>)", re.DOTALL
)
ANSWER_LIMIT = 1500


def _digest(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def input_hash(request: LLMRequest) -> str:
    return _digest(request.user)


def _article_answer(request: LLMRequest) -> str | None:
    found = ARTICLE.search(request.user) if request.task == LLMTask.ASSISTANT else None
    if found is None:
        return None
    answer = {
        "in_scope": True,
        "answer": found["answer"][:ANSWER_LIMIT],
        "citations": [found["key"]],
    }
    return json.dumps(answer, ensure_ascii=False)


class StubAdapter:
    name = "stub"

    def __init__(self, root: Path = STUB_DIR) -> None:
        self.root = root

    def complete(
        self, model: ModelConfig, request: LLMRequest, _json_schema: dict[str, object], /
    ) -> ProviderResponse:
        folder = self.root / request.task.value
        for name in (input_hash(request), _digest(HISTORY.sub("-", request.user))):
            prepared = folder / f"{name}.json"
            if prepared.exists():
                return ProviderResponse(text=prepared.read_text(encoding="utf-8"))
        article = _article_answer(request)
        if article is not None:
            return ProviderResponse(text=article)
        default = folder / "default.json"
        if default.exists():
            return ProviderResponse(text=default.read_text(encoding="utf-8"))
        message = f"no stub response for {request.task.value} ({model.model})"
        raise ProviderUnavailableError(message)
