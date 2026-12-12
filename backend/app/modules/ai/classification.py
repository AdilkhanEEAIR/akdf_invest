from dataclasses import dataclass

from pydantic import BaseModel

from app.modules.ai.prompts import classification as prompt
from app.modules.ai.schemas import Classification, ClassificationResult, SignalRead
from app.modules.ai.types import LLMGateway, LLMRequest, LLMTask
from app.modules.applications.public import ApplicationFacts
from app.modules.rules.public import SectorEntry


@dataclass(frozen=True)
class ClassificationInput:
    facts: ApplicationFacts
    sectors: list[SectorEntry]
    categories: list[str]
    plan_text: str

    def fingerprint(self) -> dict[str, object]:
        return {
            "project": [value for _, value in self.project()],
            "sectors": [sector.code for sector in self.sectors],
            "categories": self.categories,
            "plan": self.plan_text[: prompt.INPUT_CHARS],
        }

    def project(self) -> list[tuple[str, str | None]]:
        return [
            ("Title", self.facts.title),
            ("Description", self.facts.description),
            ("Goals", self.facts.goals),
        ]


class Classified(BaseModel):
    result: ClassificationResult
    provider: str
    model: str


def build_request(data: ClassificationInput, *, use_cache: bool = True) -> LLMRequest:
    return LLMRequest(
        task=LLMTask.CLASSIFICATION,
        prompt_version=prompt.PROMPT_VERSION,
        system=prompt.SYSTEM,
        user=prompt.build_user(
            data.project(),
            [(sector.code, sector.name) for sector in data.sectors],
            data.categories,
            data.plan_text,
        ),
        max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
        application_id=data.facts.id,
        use_cache=use_cache,
    )


def _normalized(text: str) -> str:
    return " ".join(text.split()).casefold()


def interpret(
    answer: Classification, data: ClassificationInput, source: str
) -> ClassificationResult:
    codes = {sector.code for sector in data.sectors}
    sector = answer.sector_code if answer.sector_code in codes else None
    haystack = _normalized(source)
    signals = [
        SignalRead(
            category=signal.category,
            quote=signal.quote,
            confidence=signal.confidence,
            verified=_normalized(signal.quote) in haystack,
        )
        for signal in answer.signals
        if signal.category in data.categories
    ]
    form_sector = data.facts.sector_code
    return ClassificationResult(
        sector_code=sector,
        sector_confidence=answer.sector_confidence if sector else 0,
        form_sector_code=form_sector,
        matches_form=None if sector is None or form_sector is None else sector == form_sector,
        signals=signals,
    )


def classify(
    gateway: LLMGateway, data: ClassificationInput, *, use_cache: bool = True
) -> Classified:
    request = build_request(data, use_cache=use_cache)
    result = gateway.complete(request, Classification)
    return Classified(
        result=interpret(result.data, data, request.user),
        provider=result.provider,
        model=result.model,
    )
