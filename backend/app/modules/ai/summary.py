from dataclasses import dataclass

from pydantic import BaseModel

from app.modules.ai.prompts import summary as prompt
from app.modules.ai.schemas import Summary
from app.modules.ai.types import LLMGateway, LLMRequest, LLMTask
from app.modules.applications.public import ApplicationFacts

PROJECT_FIELDS = (
    ("Title", "title"),
    ("Sector", "sector_code"),
    ("Description", "description"),
    ("Goals", "goals"),
    ("Total project cost", "total_project_cost"),
    ("Requested amount", "requested_amount"),
    ("New jobs", "new_jobs_count"),
    ("Implementation months", "implementation_months"),
    ("Investment term months", "investment_term_months"),
    ("Projected annual revenue", "projected_annual_revenue"),
    ("Payback months", "payback_months"),
)


@dataclass(frozen=True)
class SummaryInput:
    facts: ApplicationFacts
    rules: list[str]
    plan_text: str

    def project(self) -> list[tuple[str, object]]:
        values = self.facts.model_dump()
        return [(label, values.get(name)) for label, name in PROJECT_FIELDS]

    def user(self) -> str:
        return prompt.build_user(self.project(), self.rules, self.plan_text)


class Summarized(BaseModel):
    result: Summary
    provider: str
    model: str


def summarize(gateway: LLMGateway, data: SummaryInput, *, use_cache: bool = True) -> Summarized:
    request = LLMRequest(
        task=LLMTask.SUMMARY,
        prompt_version=prompt.PROMPT_VERSION,
        system=prompt.SYSTEM,
        user=data.user(),
        max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
        application_id=data.facts.id,
        use_cache=use_cache,
    )
    result = gateway.complete(request, Summary)
    return Summarized(result=result.data, provider=result.provider, model=result.model)
