from typing import get_args

from pydantic import BaseModel

from app.modules.ai.draft_facts import DraftInput
from app.modules.ai.draft_numbers import unsupported_numbers, written_numbers
from app.modules.ai.prompts import conclusion_draft as prompt
from app.modules.ai.schemas import (
    ConclusionDraft,
    DraftField,
    DraftPart,
    DraftResult,
    UnverifiedNumber,
)
from app.modules.ai.types import LLMGateway, LLMRequest, LLMTask


class Drafted(BaseModel):
    result: DraftResult
    provider: str
    model: str


def checked(draft: ConclusionDraft, source: str, missing: list[DraftPart]) -> DraftResult:
    allowed = written_numbers(source)
    unverified = []
    fields: tuple[DraftField, ...] = get_args(DraftField)
    for field in fields:
        value: str | list[str] = getattr(draft, field)
        text = value if isinstance(value, str) else "\n".join(value)
        unverified += [
            UnverifiedNumber(field=field, text=number)
            for number in unsupported_numbers(text, allowed)
        ]
    return DraftResult(**draft.model_dump(), unverified=unverified, missing=missing)


def draft_conclusion(gateway: LLMGateway, data: DraftInput, *, use_cache: bool = True) -> Drafted:
    user = data.user()
    request = LLMRequest(
        task=LLMTask.CONCLUSION_DRAFT,
        prompt_version=prompt.PROMPT_VERSION,
        system=prompt.SYSTEM,
        user=user,
        max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
        application_id=data.facts.id,
        use_cache=use_cache,
    )
    answer = gateway.complete(request, ConclusionDraft)
    return Drafted(
        result=checked(answer.data, user, data.missing()),
        provider=answer.provider,
        model=answer.model,
    )
