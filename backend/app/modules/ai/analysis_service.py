import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core import events
from app.core.errors import AppError
from app.core.i18n.translator import Locale
from app.core.jobs.public import Job, JobRegistry, NewJob, PermanentJobError, enqueue
from app.core.storage import FileStorage
from app.modules.ai.bank_statement import StatementInput, read_statement
from app.modules.ai.classification import ClassificationInput, classify
from app.modules.ai.comparison import ComparisonInput, compare
from app.modules.ai.completeness import check_plan
from app.modules.ai.conclusion_draft import draft_conclusion
from app.modules.ai.draft_facts import DraftInput, RuleLine
from app.modules.ai.extraction import extract_indicators
from app.modules.ai.financial_model import ModelFileError, ModelInput, read_model
from app.modules.ai.models import AIAnalysis, AnalysisKind, AnalysisStatus
from app.modules.ai.prompts import classification as classification_prompt
from app.modules.ai.prompts import comparison as comparison_prompt
from app.modules.ai.prompts import conclusion_draft as draft_prompt
from app.modules.ai.prompts import extraction as extraction_prompt
from app.modules.ai.prompts import model_rows as model_prompt
from app.modules.ai.prompts import plan_sections as sections_prompt
from app.modules.ai.prompts import statement_columns as statement_prompt
from app.modules.ai.prompts import summary as summary_prompt
from app.modules.ai.schemas import (
    ComparisonResult,
    CompletenessResult,
    ExtractionResult,
    FinancialModelResult,
)
from app.modules.ai.summary import SummaryInput, summarize
from app.modules.ai.types import AllProvidersFailedError, LLMGateway
from app.modules.applications.public import ApplicationStatus, application_facts
from app.modules.documents.public import (
    DocumentKind,
    UnreadableWorkbookError,
    WorkbookTooLargeError,
    bank_statement_file,
    business_plan_text,
    financial_model_file,
    read_operations,
)
from app.modules.rules.public import (
    active_profile,
    latest_evaluation,
    prohibited_activity_codes,
    sector_catalog,
)
from app.modules.scoring.public import score_summary

AI_ATTEMPTS = 5
JOB_KINDS = {
    AnalysisKind.EXTRACTION: "ai.extract_indicators",
    AnalysisKind.CLASSIFICATION: "ai.classify",
    AnalysisKind.COMPARISON: "ai.compare",
    AnalysisKind.SUMMARY: "ai.summarize",
    AnalysisKind.FINANCIAL_MODEL: "ai.read_model",
    AnalysisKind.COMPLETENESS: "ai.check_plan",
    AnalysisKind.CONCLUSION_DRAFT: "ai.draft_conclusion",
    AnalysisKind.BANK_STATEMENT: "ai.read_statement",
}
DEFAULT_PRIORITY = 100
PRIORITIES = {
    AnalysisKind.FINANCIAL_MODEL: 200,
    AnalysisKind.COMPLETENESS: 200,
    AnalysisKind.CONCLUSION_DRAFT: 50,
    AnalysisKind.BANK_STATEMENT: 200,
}
INACTIVE_STATUSES = frozenset({ApplicationStatus.DRAFT, ApplicationStatus.WITHDRAWN})
START_KINDS = (
    AnalysisKind.EXTRACTION,
    AnalysisKind.CLASSIFICATION,
    AnalysisKind.COMPLETENESS,
)
FOLLOW_UPS: dict[AnalysisKind, tuple[AnalysisKind, ...]] = {
    AnalysisKind.EXTRACTION: (AnalysisKind.COMPARISON, AnalysisKind.SUMMARY)
}
RULES_LOCALE: Locale = "en"
DRAFT_LOCALE: Locale = "ru"


@dataclass(frozen=True)
class Outcome:
    result: dict[str, object]
    provider: str | None
    model: str | None


@dataclass(frozen=True)
class Execution:
    gateway: LLMGateway
    storage: FileStorage
    use_cache: bool


@dataclass(frozen=True)
class Prepared:
    digest: str
    prompt_version: str
    execute: Callable[[Execution], Outcome]


Preparer = Callable[[Session, UUID], Prepared | None]


def digest_of(payload: dict[str, object]) -> str:
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()


def prepare_extraction(session: Session, application_id: UUID) -> Prepared | None:
    plan = business_plan_text(session, application_id)
    if plan is None:
        return None

    def execute(run: Execution) -> Outcome:
        extracted = extract_indicators(
            run.gateway, plan.pages, application_id, use_cache=run.use_cache
        )
        return Outcome(
            extracted.result.model_dump(mode="json"), extracted.provider, extracted.model
        )

    return Prepared(
        digest=digest_of({"document_id": str(plan.document_id), "text": plan.text_sha256}),
        prompt_version=extraction_prompt.PROMPT_VERSION,
        execute=execute,
    )


def prepare_completeness(session: Session, application_id: UUID) -> Prepared | None:
    plan = business_plan_text(session, application_id)
    if plan is None:
        return None

    def execute(run: Execution) -> Outcome:
        checked = check_plan(run.gateway, plan.pages, application_id, use_cache=run.use_cache)
        return Outcome(checked.result.model_dump(mode="json"), checked.provider, checked.model)

    return Prepared(
        digest=digest_of({"document_id": str(plan.document_id), "text": plan.text_sha256}),
        prompt_version=sections_prompt.PROMPT_VERSION,
        execute=execute,
    )


def classification_input(session: Session, application_id: UUID) -> ClassificationInput | None:
    facts = application_facts(session, application_id)
    plan = business_plan_text(session, application_id)
    if facts is None or plan is None:
        return None
    return ClassificationInput(
        facts=facts,
        sectors=sector_catalog(session),
        categories=prohibited_activity_codes(session),
        plan_text="\n\n".join(page.strip() for page in plan.pages),
    )


def prepare_classification(session: Session, application_id: UUID) -> Prepared | None:
    data = classification_input(session, application_id)
    if data is None:
        return None

    def execute(run: Execution) -> Outcome:
        classified = classify(run.gateway, data, use_cache=run.use_cache)
        return Outcome(
            classified.result.model_dump(mode="json"), classified.provider, classified.model
        )

    return Prepared(
        digest=digest_of(data.fingerprint()),
        prompt_version=classification_prompt.PROMPT_VERSION,
        execute=execute,
    )


def current_analysis(
    session: Session, application_id: UUID, kind: AnalysisKind
) -> AIAnalysis | None:
    return session.scalars(
        select(AIAnalysis).where(
            AIAnalysis.application_id == application_id,
            AIAnalysis.kind == kind.value,
            AIAnalysis.is_current.is_(True),
        )
    ).first()


def prepare_comparison(session: Session, application_id: UUID) -> Prepared | None:
    facts = application_facts(session, application_id)
    extraction = current_analysis(session, application_id, AnalysisKind.EXTRACTION)
    if facts is None or extraction is None or extraction.result is None:
        return None
    data = ComparisonInput(
        facts=facts,
        extraction=ExtractionResult.model_validate(extraction.result),
        tolerance_percent=active_profile(session).config.comparison_tolerance_percent,
    )

    def execute(run: Execution) -> Outcome:
        compared = compare(run.gateway, data, use_cache=run.use_cache)
        return Outcome(compared.result.model_dump(mode="json"), compared.provider, compared.model)

    return Prepared(
        digest=digest_of(
            {
                "form": facts.model_dump(mode="json", exclude={"status", "number"}),
                "extraction": extraction.result,
                "tolerance": data.tolerance_percent,
            }
        ),
        prompt_version=comparison_prompt.PROMPT_VERSION,
        execute=execute,
    )


def _rule_lines(session: Session, application_id: UUID) -> list[str]:
    evaluation = latest_evaluation(session, application_id, RULES_LOCALE)
    if evaluation is None:
        return []
    return [f"Overall: {evaluation.overall}"] + [
        f"{item.code} {item.status} ({item.severity}): {item.explanation}"
        for item in evaluation.results
    ]


def prepare_summary(session: Session, application_id: UUID) -> Prepared | None:
    facts = application_facts(session, application_id)
    plan = business_plan_text(session, application_id)
    if facts is None or plan is None:
        return None
    data = SummaryInput(
        facts=facts,
        rules=_rule_lines(session, application_id),
        plan_text="\n\n".join(page.strip() for page in plan.pages),
    )

    def execute(run: Execution) -> Outcome:
        summarized = summarize(run.gateway, data, use_cache=run.use_cache)
        return Outcome(
            summarized.result.model_dump(mode="json"), summarized.provider, summarized.model
        )

    return Prepared(
        digest=digest_of({"text": data.user()}),
        prompt_version=summary_prompt.PROMPT_VERSION,
        execute=execute,
    )


def prepare_financial_model(session: Session, application_id: UUID) -> Prepared | None:
    facts = application_facts(session, application_id)
    file = financial_model_file(session, application_id)
    if facts is None or file is None:
        return None
    data = ModelInput(
        document_id=file.document_id,
        facts=facts,
        tolerance_percent=active_profile(session).config.comparison_tolerance_percent,
    )

    def execute(run: Execution) -> Outcome:
        content = run.storage.read(file.storage_key)
        read = read_model(run.gateway, data, content, use_cache=run.use_cache)
        return Outcome(read.result.model_dump(mode="json"), read.provider, read.model)

    return Prepared(
        digest=digest_of(
            {
                "document_id": str(file.document_id),
                "file": file.sha256,
                "revenue": facts.projected_annual_revenue,
                "profit": facts.projected_annual_net_profit,
                "tolerance": data.tolerance_percent,
            }
        ),
        prompt_version=model_prompt.PROMPT_VERSION,
        execute=execute,
    )


def _result[T: BaseModel](
    session: Session, application_id: UUID, kind: AnalysisKind, schema: type[T]
) -> T | None:
    analysis = current_analysis(session, application_id, kind)
    if analysis is None or analysis.status != AnalysisStatus.SUCCEEDED:
        return None
    return schema.model_validate(analysis.result)


def prepare_conclusion_draft(session: Session, application_id: UUID) -> Prepared | None:
    facts = application_facts(session, application_id)
    evaluation = latest_evaluation(session, application_id, DRAFT_LOCALE)
    if facts is None or evaluation is None:
        return None
    score = score_summary(session, application_id)
    data = DraftInput(
        facts=facts,
        rules=[RuleLine(item.explanation, item.status) for item in evaluation.results],
        comparison=_result(session, application_id, AnalysisKind.COMPARISON, ComparisonResult),
        risk_band=score.band if score else None,
        model=_result(session, application_id, AnalysisKind.FINANCIAL_MODEL, FinancialModelResult),
        completeness=_result(
            session, application_id, AnalysisKind.COMPLETENESS, CompletenessResult
        ),
    )

    def execute(run: Execution) -> Outcome:
        drafted = draft_conclusion(run.gateway, data, use_cache=run.use_cache)
        return Outcome(drafted.result.model_dump(mode="json"), drafted.provider, drafted.model)

    return Prepared(
        digest=digest_of({"text": data.user()}),
        prompt_version=draft_prompt.PROMPT_VERSION,
        execute=execute,
    )


def prepare_bank_statement(session: Session, application_id: UUID) -> Prepared | None:
    facts = application_facts(session, application_id)
    file = bank_statement_file(session, application_id)
    if facts is None or file is None:
        return None
    data = StatementInput(
        document_id=file.document_id,
        application_id=application_id,
        form_revenue=facts.current_annual_revenue,
        tolerance_percent=active_profile(session).config.comparison_tolerance_percent,
    )

    def execute(run: Execution) -> Outcome:
        content = run.storage.read(file.storage_key)
        try:
            table = read_operations(content, is_pdf=file.is_pdf)
        except WorkbookTooLargeError as error:
            raise ModelFileError("ai.file_too_large") from error
        except UnreadableWorkbookError as error:
            raise ModelFileError("ai.file_unreadable") from error
        read = read_statement(run.gateway, data, table, use_cache=run.use_cache)
        return Outcome(read.result.model_dump(mode="json"), read.provider, read.model)

    return Prepared(
        digest=digest_of(
            {
                "document_id": str(file.document_id),
                "file": file.sha256,
                "revenue": facts.current_annual_revenue,
                "tolerance": data.tolerance_percent,
            }
        ),
        prompt_version=statement_prompt.PROMPT_VERSION,
        execute=execute,
    )


PREPARERS: dict[AnalysisKind, Preparer] = {
    AnalysisKind.EXTRACTION: prepare_extraction,
    AnalysisKind.CLASSIFICATION: prepare_classification,
    AnalysisKind.COMPARISON: prepare_comparison,
    AnalysisKind.SUMMARY: prepare_summary,
    AnalysisKind.FINANCIAL_MODEL: prepare_financial_model,
    AnalysisKind.COMPLETENESS: prepare_completeness,
    AnalysisKind.CONCLUSION_DRAFT: prepare_conclusion_draft,
    AnalysisKind.BANK_STATEMENT: prepare_bank_statement,
}


def _find(
    session: Session, application_id: UUID, kind: AnalysisKind, digest: str, version: str
) -> AIAnalysis | None:
    return session.scalars(
        select(AIAnalysis).where(
            AIAnalysis.application_id == application_id,
            AIAnalysis.kind == kind.value,
            AIAnalysis.input_hash == digest,
            AIAnalysis.prompt_version == version,
        )
    ).one_or_none()


def _make_current(session: Session, analysis: AIAnalysis) -> None:
    session.execute(
        update(AIAnalysis)
        .where(
            AIAnalysis.application_id == analysis.application_id,
            AIAnalysis.kind == analysis.kind,
            AIAnalysis.id != analysis.id,
        )
        .values(is_current=False)
    )
    analysis.is_current = True


@dataclass(frozen=True)
class RunRequest:
    application_id: UUID
    kind: AnalysisKind
    run_number: int | None = None
    created_by_id: UUID | None = None


def enqueue_analysis(session: Session, run: RunRequest) -> Job | None:
    prepared = PREPARERS[run.kind](session, run.application_id)
    if prepared is None:
        return None
    analysis = _find(
        session, run.application_id, run.kind, prepared.digest, prepared.prompt_version
    )
    forced = run.run_number is not None
    if analysis is None:
        analysis = AIAnalysis(
            application_id=run.application_id,
            kind=run.kind.value,
            status=AnalysisStatus.PENDING,
            input_hash=prepared.digest,
            prompt_version=prepared.prompt_version,
        )
        session.add(analysis)
        session.flush()
    elif forced and analysis.status != AnalysisStatus.RUNNING:
        analysis.status = AnalysisStatus.PENDING
        analysis.error_code = None
    _make_current(session, analysis)
    if analysis.status == AnalysisStatus.SUCCEEDED and not forced:
        return None
    suffix = f":run{run.run_number}" if forced else ""
    return enqueue(
        session,
        NewJob(
            kind=JOB_KINDS[run.kind],
            payload={
                "application_id": str(run.application_id),
                "kind": run.kind.value,
                "input_hash": prepared.digest,
                "prompt_version": prepared.prompt_version,
                "use_cache": not forced,
            },
            max_attempts=AI_ATTEMPTS,
            dedupe_key=f"ai.{run.kind.value}:{run.application_id}:{prepared.digest}{suffix}",
            application_id=run.application_id,
            created_by_id=run.created_by_id,
            priority=PRIORITIES.get(run.kind, DEFAULT_PRIORITY),
        ),
    )


def _finish_failed(session: Session, analysis: AIAnalysis, code: str) -> PermanentJobError:
    analysis.status = AnalysisStatus.FAILED
    analysis.error_code = code
    session.commit()
    return PermanentJobError(code)


@dataclass(frozen=True)
class Tools:
    gateway: LLMGateway
    storage: FileStorage


def run_analysis(session: Session, tools: Tools, job: Job) -> dict[str, Any]:
    application_id = UUID(str(job.payload["application_id"]))
    kind = AnalysisKind(str(job.payload["kind"]))
    digest = str(job.payload["input_hash"])
    analysis = _find(session, application_id, kind, digest, str(job.payload["prompt_version"]))
    if analysis is None:
        raise PermanentJobError("ai.analysis_not_found")
    prepared = PREPARERS[kind](session, application_id)
    if prepared is None or prepared.digest != digest:
        raise _finish_failed(session, analysis, "ai.input_changed")
    analysis.status = AnalysisStatus.RUNNING
    session.commit()
    run = Execution(tools.gateway, tools.storage, bool(job.payload.get("use_cache", True)))
    try:
        outcome = prepared.execute(run)
    except ModelFileError as error:
        raise _finish_failed(session, analysis, error.code) from error
    except AllProvidersFailedError:
        if job.attempts >= job.max_attempts:
            raise _finish_failed(session, analysis, "ai.unavailable") from None
        analysis.status = AnalysisStatus.PENDING
        session.commit()
        raise
    analysis.status = AnalysisStatus.SUCCEEDED
    analysis.result = outcome.result
    analysis.provider = outcome.provider
    analysis.model = outcome.model
    analysis.error_code = None
    for follow_up in FOLLOW_UPS.get(kind, ()):
        enqueue_analysis(session, RunRequest(application_id, follow_up))
    session.commit()
    return {"provider": outcome.provider, "model": outcome.model}


def run_number(session: Session, application_id: UUID, kind: AnalysisKind) -> int:
    count = session.scalar(
        select(func.count())
        .select_from(Job)
        .where(Job.application_id == application_id, Job.kind == JOB_KINDS[kind])
    )
    return (count or 0) + 1


def is_active(session: Session, application_id: UUID) -> bool:
    facts = application_facts(session, application_id)
    return facts is not None and facts.status not in INACTIVE_STATUSES


def start_analysis(session: Session, application_id: UUID) -> None:
    if not is_active(session, application_id):
        return
    if business_plan_text(session, application_id) is None:
        return
    for kind in START_KINDS:
        enqueue_analysis(session, RunRequest(application_id, kind))


def start_model_analysis(session: Session, application_id: UUID) -> None:
    if is_active(session, application_id):
        enqueue_analysis(session, RunRequest(application_id, AnalysisKind.FINANCIAL_MODEL))


def start_statement_analysis(session: Session, application_id: UUID) -> None:
    if is_active(session, application_id):
        enqueue_analysis(session, RunRequest(application_id, AnalysisKind.BANK_STATEMENT))


def on_application_submitted(session: Session, event: events.ApplicationSubmitted) -> None:
    start_analysis(session, event.application_id)
    start_model_analysis(session, event.application_id)
    start_statement_analysis(session, event.application_id)


def on_statement_uploaded(session: Session, event: events.StatementUploaded) -> None:
    start_statement_analysis(session, event.application_id)


def on_workbook_checked(session: Session, event: events.WorkbookChecked) -> None:
    start_model_analysis(session, event.application_id)


def on_document_text_extracted(session: Session, event: events.DocumentTextExtracted) -> None:
    if event.kind == DocumentKind.BUSINESS_PLAN:
        start_analysis(session, event.application_id)


def register_jobs(registry: JobRegistry, gateway: LLMGateway, storage: FileStorage) -> None:
    tools = Tools(gateway, storage)

    def handle(session: Session, job: Job) -> dict[str, Any]:
        return run_analysis(session, tools, job)

    for job_kind in JOB_KINDS.values():
        registry.register(job_kind, handle)


ALL_KINDS = tuple(kind for kind in AnalysisKind if kind != AnalysisKind.CONCLUSION_DRAFT)


def run_manually(
    session: Session, application_id: UUID, kinds: list[AnalysisKind], user_id: UUID
) -> list[UUID]:
    facts = application_facts(session, application_id)
    if facts is None:
        raise AppError("resource.not_found", 404)
    if facts.status in INACTIVE_STATUSES:
        raise AppError("application.invalid_transition", 409)
    job_ids = []
    for kind in kinds or ALL_KINDS:
        job = enqueue_analysis(
            session,
            RunRequest(application_id, kind, run_number(session, application_id, kind), user_id),
        )
        if job is not None:
            job_ids.append(job.id)
    if not job_ids:
        raise AppError("ai.input_missing", 409)
    session.commit()
    return job_ids


class AnalysisRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    kind: AnalysisKind
    status: AnalysisStatus
    result: dict[str, object] | None
    provider: str | None
    model: str | None
    error_code: str | None
    updated_at: datetime


def current_analyses(session: Session, application_id: UUID) -> list[AnalysisRead]:
    rows = {
        row.kind: row
        for row in session.scalars(
            select(AIAnalysis).where(
                AIAnalysis.application_id == application_id, AIAnalysis.is_current.is_(True)
            )
        )
    }
    return [AnalysisRead.model_validate(rows[kind]) for kind in ALL_KINDS if kind in rows]
