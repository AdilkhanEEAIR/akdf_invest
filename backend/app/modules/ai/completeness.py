from uuid import UUID

from pydantic import BaseModel

from app.modules.ai.extraction import Page, chunk_pages, quote_on_page
from app.modules.ai.prompts import plan_sections as prompt
from app.modules.ai.schemas import (
    CompletenessResult,
    PlanSection,
    PlanSections,
    SectionCounts,
    SectionRead,
    SectionStatus,
)
from app.modules.ai.types import LLMGateway, LLMRequest, LLMResult, LLMTask

STRENGTH: dict[SectionStatus, int] = {"present": 3, "partial": 2, "unverified": 1, "missing": 0}


def _read(section: PlanSection, pages: dict[int, str]) -> SectionRead:
    if section.status == "missing":
        return SectionRead(code=section.code, status="missing", quote=None, page=None, lacks=None)
    verified = quote_on_page(section.quote, section.page, pages)
    return SectionRead(
        code=section.code,
        status=section.status if verified else "unverified",
        quote=section.quote,
        page=section.page if section.page in pages else None,
        lacks=section.lacks if section.status == "partial" else None,
    )


def merge(answers: list[PlanSections], pages: list[str]) -> CompletenessResult:
    by_number = dict(enumerate(pages, start=1))
    best: dict[str, SectionRead] = {}
    answered: dict[str, int] = {}
    for answer in answers:
        found = {section.code: _read(section, by_number) for section in answer.sections}
        for code, read in found.items():
            answered[code] = answered.get(code, 0) + 1
            if code not in best or STRENGTH[read.status] > STRENGTH[best[code].status]:
                best[code] = read
    sections = []
    for code in prompt.SECTIONS:
        section = best.get(code)
        skipped = answered.get(code, 0) < len(answers)
        if section is None or (section.status == "missing" and skipped):
            section = SectionRead(code=code, status="unverified", quote=None, page=None, lacks=None)
        sections.append(section)
    statuses = [section.status for section in sections]
    return CompletenessResult(
        sections=sections,
        counts=SectionCounts(
            present=statuses.count("present"),
            partial=statuses.count("partial"),
            missing=statuses.count("missing"),
            unverified=statuses.count("unverified"),
        ),
        chunk_count=len(answers),
    )


def _ask(
    gateway: LLMGateway, chunk: list[Page], application_id: UUID, *, use_cache: bool
) -> LLMResult[PlanSections]:
    return gateway.complete(
        LLMRequest(
            task=LLMTask.PLAN_SECTIONS,
            prompt_version=prompt.PROMPT_VERSION,
            system=prompt.SYSTEM,
            user=prompt.build_user(chunk),
            max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
            application_id=application_id,
            use_cache=use_cache,
        ),
        PlanSections,
    )


class PlanChecked(BaseModel):
    result: CompletenessResult
    provider: str
    model: str


def check_plan(
    gateway: LLMGateway, pages: list[str], application_id: UUID, *, use_cache: bool = True
) -> PlanChecked:
    answers = [
        _ask(gateway, chunk, application_id, use_cache=use_cache) for chunk in chunk_pages(pages)
    ]
    return PlanChecked(
        result=merge([answer.data for answer in answers], pages),
        provider=answers[-1].provider,
        model=answers[-1].model,
    )
