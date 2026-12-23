from dataclasses import dataclass
from uuid import UUID

from pydantic import BaseModel

from app.modules.ai.prompts import extraction as prompt
from app.modules.ai.schemas import (
    INDICATOR_NAMES,
    Evidence,
    ExtractedIndicators,
    ExtractionResult,
    IndicatorRead,
)
from app.modules.ai.types import LLMGateway, LLMRequest, LLMTask

CHUNK_CHARS = 120_000

Page = tuple[int, str]


@dataclass(frozen=True)
class ChunkAnswer:
    indicators: ExtractedIndicators
    provider: str
    model: str


def chunk_pages(pages: list[str], limit: int = CHUNK_CHARS) -> list[list[Page]]:
    chunks: list[list[Page]] = []
    current: list[Page] = []
    size = 0
    for number, text in enumerate(pages, start=1):
        if current and size + len(text) > limit:
            chunks.append(current)
            current, size = [], 0
        current.append((number, text))
        size += len(text)
    if current:
        chunks.append(current)
    return chunks


def _normalized(text: str) -> str:
    return " ".join(text.split()).casefold()


def quote_on_page(quote: str | None, page: int | None, pages: dict[int, str]) -> bool:
    return bool(
        quote
        and page is not None
        and page in pages
        and _normalized(quote) in _normalized(pages[page])
    )


def _read(evidence: Evidence, value: float | str | None, pages: dict[int, str]) -> IndicatorRead:
    page = evidence.page if evidence.page in pages else None
    verified = value is not None and quote_on_page(evidence.quote, page, pages)
    return IndicatorRead(
        value=value,
        unit=evidence.unit,
        quote=evidence.quote,
        page=page,
        confidence=evidence.confidence,
        verified=verified,
    )


def _indicator(indicators: ExtractedIndicators, name: str, pages: dict[int, str]) -> IndicatorRead:
    item = getattr(indicators, name)
    if not isinstance(item, Evidence):
        raise TypeError(name)
    value = item.model_dump().get("value")
    known = value if isinstance(value, float | str) else None
    return _read(item, known, pages)


def merge(answers: list[ExtractedIndicators], pages: list[str]) -> ExtractionResult:
    by_number = dict(enumerate(pages, start=1))
    merged: dict[str, IndicatorRead] = {}
    conflicts: list[str] = []
    for name in INDICATOR_NAMES:
        candidates = [_indicator(answer, name, by_number) for answer in answers]
        found = [item for item in candidates if item.value is not None]
        if not found:
            merged[name] = candidates[0]
            continue
        merged[name] = max(found, key=lambda item: (item.verified, item.confidence))
        if len({str(item.value).casefold() for item in found}) > 1:
            conflicts.append(name)
    return ExtractionResult(indicators=merged, conflicts=conflicts, chunk_count=len(answers))


def _ask(
    gateway: LLMGateway, chunk: list[Page], application_id: UUID, *, use_cache: bool
) -> ChunkAnswer:
    request = LLMRequest(
        task=LLMTask.EXTRACTION,
        prompt_version=prompt.PROMPT_VERSION,
        system=prompt.SYSTEM,
        user=prompt.build_user(chunk),
        max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
        application_id=application_id,
        use_cache=use_cache,
    )
    result = gateway.complete(request, ExtractedIndicators)
    return ChunkAnswer(result.data, result.provider, result.model)


class Extracted(BaseModel):
    result: ExtractionResult
    provider: str
    model: str


def extract_indicators(
    gateway: LLMGateway, pages: list[str], application_id: UUID, *, use_cache: bool = True
) -> Extracted:
    answers = [
        _ask(gateway, chunk, application_id, use_cache=use_cache) for chunk in chunk_pages(pages)
    ]
    return Extracted(
        result=merge([answer.indicators for answer in answers], pages),
        provider=answers[-1].provider,
        model=answers[-1].model,
    )
