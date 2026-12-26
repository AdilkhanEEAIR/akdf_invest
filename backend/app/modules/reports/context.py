from dataclasses import dataclass
from datetime import date, datetime
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.i18n.translator import Locale
from app.core.workdays import fund_zone, local_date
from app.modules.ai.public import AnalysisKind, current_result
from app.modules.applications.public import (
    VoteChoice,
    application_record,
    closed_round_record,
    conclusion_record,
)
from app.modules.reports.labels import LabelSet
from app.modules.reports.render import Context
from app.modules.rules.public import (
    active_profile,
    latest_evaluation,
    profile_info,
    region_name,
    sector_name,
)
from app.modules.scoring.public import score_summary


@dataclass(frozen=True)
class ReportRequest:
    application_id: UUID
    locale: str
    generated_by: str


def report_locale(value: str) -> Locale:
    if value == "ky":
        return "ky"
    if value == "en":
        return "en"
    return "ru"


def _snapshot(snapshot: dict[str, object] | None, key: str) -> object:
    return (snapshot or {}).get(key)


def _date(value: datetime | None, offset: int) -> object:
    return local_date(value, offset) if value else None


def _calendar_date(value: object) -> object:
    if not isinstance(value, str):
        return value
    try:
        return date.fromisoformat(value)
    except ValueError:
        return value


def _share(requested: int | None, total: int | None) -> float | None:
    if not requested or not total:
        return None
    return round(requested / total * 100, 1)


def _rules(session: Session, request: ReportRequest, labels: LabelSet) -> Context:
    evaluation = latest_evaluation(session, request.application_id, report_locale(request.locale))
    if evaluation is None:
        return {"overall": None, "rows": []}
    rows: list[object] = [
        {
            "code": result.code,
            "status": labels.text("rule_status", result.status),
            "actual": result.actual,
            "threshold": result.threshold,
            "explanation": result.explanation,
        }
        for result in evaluation.results
    ]
    return {"overall": labels.text("overall", evaluation.overall), "rows": rows}


def _comparison(session: Session, application_id: UUID, labels: LabelSet) -> Context:
    result = current_result(session, application_id, AnalysisKind.COMPARISON) or {}
    rows = result.get("rows")
    items: list[object] = []
    for row in rows if isinstance(rows, list) else []:
        if not isinstance(row, dict):
            continue
        items.append(
            {
                "field": labels.text("fields", str(row.get("field"))),
                "form_value": row.get("form_value"),
                "document_value": row.get("document_value"),
                "status": labels.text("comparison_status", str(row.get("status"))),
                "deviation_percent": row.get("deviation_percent"),
                "explanation": row.get("explanation"),
            }
        )
    return {"rows": items}


def _summary(session: Session, application_id: UUID, labels: LabelSet) -> Context:
    result = current_result(session, application_id, AnalysisKind.SUMMARY) or {}
    strengths = result.get("strengths")
    weaknesses = result.get("weaknesses")
    return {
        "summary": result.get("summary"),
        "strengths": [{"text": item} for item in strengths] if isinstance(strengths, list) else [],
        "weaknesses": [
            {
                "text": item.get("text"),
                "severity": labels.text("severity", str(item.get("severity"))),
            }
            for item in (weaknesses if isinstance(weaknesses, list) else [])
            if isinstance(item, dict)
        ],
    }


def _risk(session: Session, application_id: UUID, labels: LabelSet) -> Context:
    summary = score_summary(session, application_id)
    if summary is None:
        return {"score": None, "band": None, "model_version": None, "contributions": []}
    contributions: list[object] = [
        {
            "feature": item.get("feature"),
            "value": item.get("value"),
            "contribution": round(float(str(item.get("contribution"))), 3),
        }
        for item in summary.contributions
    ]
    return {
        "score": round(summary.score * 100, 1),
        "band": labels.text("band", summary.band),
        "model_version": summary.model_version,
        "contributions": contributions,
    }


def _voting(
    session: Session, request: ReportRequest, labels: LabelSet, offset: int
) -> Context | None:
    locale = report_locale(request.locale)
    record = closed_round_record(session, request.application_id, locale)
    if record is None:
        return None
    choices = [vote.choice for vote in record.votes]
    reasons = dict.fromkeys(vote.reason for vote in record.votes if vote.reason)
    return {
        "position": record.position,
        "opened_at": local_date(record.opened_at, offset),
        "closed_at": local_date(record.closed_at, offset),
        "quorum": record.quorum,
        "members_count": len(record.votes),
        "result": labels.text("voting_result", record.result.value),
        "amount": record.proposal.amount,
        "share_percent": record.proposal.share_percent,
        "conditions": record.proposal.conditions,
        "rationale": record.proposal.rationale,
        "reasons": list(reasons),
        "in_favour": choices.count(VoteChoice.FOR),
        "against": choices.count(VoteChoice.AGAINST),
        "abstained": choices.count(VoteChoice.ABSTAIN),
        "recused": choices.count(VoteChoice.RECUSED),
        "silent": choices.count(None),
        "dissents": [
            {"name": vote.full_name, "text": vote.dissent} for vote in record.votes if vote.dissent
        ]
        or [{"name": "—", "text": "—"}],
        "votes": [
            {
                "name": vote.full_name,
                "choice": labels.text("vote_choice", vote.choice.value if vote.choice else "none"),
                "explanation": ". ".join(
                    part.rstrip(".") for part in (vote.reason, vote.comment) if part
                )
                or "—",
            }
            for vote in record.votes
        ],
    }


def build_context(session: Session, request: ReportRequest, labels: LabelSet) -> Context:
    application = application_record(session, request.application_id)
    if application is None:
        message = f"application {request.application_id} not found"
        raise LookupError(message)
    locale = report_locale(request.locale)
    offset = active_profile(session).config.utc_offset_hours
    snapshot = application.company_snapshot
    company_region = _snapshot(snapshot, "region_id")
    profile = profile_info(session, application.fund_profile_id)
    conclusion = conclusion_record(session, application.id)
    return {
        "label": labels.values,
        "application": {
            "number": application.number,
            "status": labels.text("status", application.status),
            "submitted_at": _date(application.submitted_at, offset),
            "decision_due_at": _date(application.decision_due_at, offset),
        },
        "company": {
            "legal_name": _snapshot(snapshot, "legal_name"),
            "inn": _snapshot(snapshot, "inn"),
            "registration_date": _calendar_date(_snapshot(snapshot, "registration_date")),
            "region": region_name(
                session, UUID(company_region) if isinstance(company_region, str) else None, locale
            ),
            "employees_count": _snapshot(snapshot, "employees_count"),
            "director_full_name": _snapshot(snapshot, "director_full_name"),
        },
        "project": {
            "title": application.title,
            "sector": sector_name(session, application.sector_id, locale),
            "region": region_name(session, application.project_region_id, locale),
            "description": application.description,
            "goals": application.goals,
            "new_jobs_count": application.new_jobs_count,
            "implementation_months": application.implementation_months,
        },
        "finance": {
            "total_project_cost": application.total_project_cost,
            "requested_amount": application.requested_amount,
            "own_contribution": application.own_contribution,
            "other_financing": application.other_financing,
            "fund_share_percent": _share(
                application.requested_amount, application.total_project_cost
            ),
            "investment_term_months": application.investment_term_months,
            "payback_months": application.payback_months,
            "projected_annual_revenue": application.projected_annual_revenue,
            "projected_annual_net_profit": application.projected_annual_net_profit,
            "exit_strategy": labels.text("exit_strategy", application.exit_strategy)
            if application.exit_strategy
            else None,
        },
        "rules": _rules(session, request, labels),
        "comparison": _comparison(session, application.id, labels),
        "risk": _risk(session, application.id, labels),
        "ai": _summary(session, application.id, labels),
        "conclusion": {
            "recommendation": labels.text("recommendation", conclusion.recommendation)
            if conclusion
            else None,
            "summary": conclusion.summary if conclusion else None,
            "strengths": conclusion.strengths if conclusion else None,
            "risks": conclusion.risks if conclusion else None,
            "conditions": conclusion.conditions if conclusion else None,
        },
        "voting": _voting(session, request, labels, offset),
        "meta": {
            "generated_at": clock.utc_now().astimezone(fund_zone(offset)).replace(microsecond=0),
            "generated_by": request.generated_by,
            "fund_name": profile.name if profile else None,
            "disclaimer": labels.text("disclaimer"),
        },
    }
