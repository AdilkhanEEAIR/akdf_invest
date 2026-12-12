import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core import events
from app.core.jobs.public import Job, JobRegistry, NewJob, PermanentJobError, enqueue
from app.modules.ai.classification import ClassificationInput, classify
from app.modules.ai.extraction import extract_indicators
from app.modules.ai.models import AIAnalysis, AnalysisKind, AnalysisStatus
from app.modules.ai.prompts import classification as classification_prompt
from app.modules.ai.prompts import extraction as extraction_prompt
from app.modules.ai.types import AllProvidersFailedError, LLMGateway
from app.modules.applications.public import ApplicationStatus, application_facts
from app.modules.documents.public import DocumentKind, business_plan_text
from app.modules.rules.public import prohibited_activity_codes, sector_catalog

AI_ATTEMPTS = 5
JOB_KINDS = {
    AnalysisKind.EXTRACTION: "ai.extract_indicators",
    AnalysisKind.CLASSIFICATION: "ai.classify",
    AnalysisKind.COMPARISON: "ai.compare",
    AnalysisKind.SUMMARY: "ai.summarize",
}
INACTIVE_STATUSES = frozenset({ApplicationStatus.DRAFT, ApplicationStatus.WITHDRAWN})
START_KINDS = (AnalysisKind.EXTRACTION, AnalysisKind.CLASSIFICATION)
FOLLOW_UPS: dict[AnalysisKind, tuple[AnalysisKind, ...]] = {}


@dataclass(frozen=True)
class Outcome:
    result: dict[str, object]
    provider: str
    model: str


@dataclass(frozen=True)
class Execution:
    gateway: LLMGateway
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


PREPARERS: dict[AnalysisKind, Preparer] = {
    AnalysisKind.EXTRACTION: prepare_extraction,
    AnalysisKind.CLASSIFICATION: prepare_classification,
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
        ),
    )


def _finish_failed(session: Session, analysis: AIAnalysis, code: str) -> PermanentJobError:
    analysis.status = AnalysisStatus.FAILED
    analysis.error_code = code
    session.commit()
    return PermanentJobError(code)


def run_analysis(session: Session, gateway: LLMGateway, job: Job) -> dict[str, Any]:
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
    try:
        outcome = prepared.execute(Execution(gateway, bool(job.payload.get("use_cache", True))))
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


def start_analysis(session: Session, application_id: UUID) -> None:
    facts = application_facts(session, application_id)
    if facts is None or facts.status in INACTIVE_STATUSES:
        return
    if business_plan_text(session, application_id) is None:
        return
    for kind in START_KINDS:
        enqueue_analysis(session, RunRequest(application_id, kind))


def on_application_submitted(session: Session, event: events.ApplicationSubmitted) -> None:
    start_analysis(session, event.application_id)


def on_document_text_extracted(session: Session, event: events.DocumentTextExtracted) -> None:
    if event.kind == DocumentKind.BUSINESS_PLAN:
        start_analysis(session, event.application_id)


def register_jobs(registry: JobRegistry, gateway: LLMGateway) -> None:
    def handle(session: Session, job: Job) -> dict[str, Any]:
        return run_analysis(session, gateway, job)

    for job_kind in JOB_KINDS.values():
        registry.register(job_kind, handle)
