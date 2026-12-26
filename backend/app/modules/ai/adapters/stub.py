import hashlib
import json
import re
from pathlib import Path

from app.core.words import stems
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
PAGES = re.compile(r"<pages>\n(?P<pages>.*)\n</pages>\nQuestion: (?P<question>.*)", re.DOTALL)
PAGE = re.compile(r"^\[(?P<mark>p\d+)\] [^\n]*, page \d+$", re.MULTILINE)
SENTENCE = re.compile(r"[^.!?\n]+(?:\n?[^.!?\n]+)*[.!?]?")
QUOTE_LIMIT = 300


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


def _page_answer(request: LLMRequest) -> str | None:
    found = PAGES.search(request.user) if request.task == LLMTask.PROJECT_QUESTION else None
    if found is None:
        return None
    wanted = stems(found["question"])
    parts = PAGE.split(found["pages"])[1:]
    best: tuple[int, str, str] = (0, "", "")
    for mark, text in zip(parts[::2], parts[1::2], strict=True):
        for sentence in SENTENCE.findall(text):
            common = len(wanted & stems(sentence))
            if common > best[0]:
                best = (common, mark, sentence.strip()[:QUOTE_LIMIT])
    statements = [{"text": best[2], "source": best[1], "quote": best[2]}] if best[0] else []
    return json.dumps({"statements": statements}, ensure_ascii=False)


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
        composed = _article_answer(request) or _page_answer(request)
        if composed is not None:
            return ProviderResponse(text=composed)
        default = folder / "default.json"
        if default.exists():
            return ProviderResponse(text=default.read_text(encoding="utf-8"))
        message = f"no stub response for {request.task.value} ({model.model})"
        raise ProviderUnavailableError(message)
