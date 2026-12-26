import pytest
from fastapi import FastAPI
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.storage import FileStorage
from app.modules.ai.models import AIAnalysis
from app.modules.ai.schemas import BankStatementResult, FinancialModelResult
from app.modules.applications.models import Application
from app.modules.auth.public import AuthService
from app.seed import seed
from tests.api.test_text_extraction import run_jobs


def current(session: Session, title: str, kind: str) -> dict[str, object]:
    application = session.scalars(select(Application).where(Application.title == title)).one()
    analysis = session.scalars(
        select(AIAnalysis).where(
            AIAnalysis.application_id == application.id,
            AIAnalysis.kind == kind,
            AIAnalysis.is_current.is_(True),
        )
    ).one()
    assert analysis.status == "succeeded"
    assert analysis.result is not None
    return analysis.result


@pytest.mark.usefixtures("client")
def test_seeded_plans_get_the_prepared_stub_answers(
    app: FastAPI, db_session: Session, settings: Settings
) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )
    run_jobs(app)

    hydro = current(db_session, "Малая ГЭС", "extraction")["indicators"]
    centre = current(db_session, "Развлекательный центр", "extraction")["indicators"]
    signals = current(db_session, "Развлекательный центр", "classification")["signals"]
    fruit = current(db_session, "Переработка плодов и ягод", "classification")

    assert isinstance(hydro, dict)
    assert isinstance(centre, dict)
    assert isinstance(signals, list)
    assert hydro["requested_amount"] == {
        "value": 520000.0,
        "unit": "USD",
        "quote": "Requested from the fund: 520,000 USD.",
        "page": 1,
        "confidence": 0.95,
        "verified": True,
    }
    assert hydro["new_jobs_count"]["value"] == 40
    assert centre["implementation_months"]["value"] is None
    assert [(item["category"], item["verified"]) for item in signals] == [("gambling", True)]
    assert (fruit["sector_code"], fruit["matches_form"], fruit["signals"]) == (
        "agro_industry",
        True,
        [],
    )
    rows = current(db_session, "Малая ГЭС", "comparison")["rows"]
    assert isinstance(rows, list)
    mismatched = {row["field"]: row for row in rows if row["status"] == "mismatch"}
    assert set(mismatched) == {
        "requested_amount",
        "total_project_cost",
        "new_jobs_count",
        "implementation_months",
        "projected_annual_revenue",
        "payback_months",
    }
    assert str(mismatched["requested_amount"]["explanation"]).startswith("В форме запрошено")
    summary = current(db_session, "Развлекательный центр", "summary")
    assert "игровой зал" in str(summary["summary"])
    generic = current(db_session, "Оптовый склад", "extraction")["indicators"]
    assert isinstance(generic, dict)
    assert generic["requested_amount"]["value"] is None
    assert_model_and_plan_checks(db_session)


def assert_model_and_plan_checks(session: Session) -> None:
    results = {
        title: FinancialModelResult.model_validate(current(session, title, "financial_model"))
        for title in ("Переработка плодов и ягод", "Малая ГЭС", "Развлекательный центр")
    }
    healthy, weak, broken = results.values()

    assert [result.base and result.base.irr_percent for result in (healthy, weak)] == [16.33, 3.13]
    assert [result.below_minimum for result in (healthy, weak)] == [False, True]
    assert all(result.periods == "consecutive" for result in results.values())
    assert [check.status for check in healthy.form] == ["match", "match"]
    assert [check.status for check in weak.form] == ["mismatch", "mismatch"]
    assert broken.flow_source == "calculated"
    assert {row.name: row.problem for row in broken.rows if row.problem} == {
        "net_cash_flow": "not_numeric"
    }

    counts = {
        title: current(session, title, "completeness")["counts"]
        for title in ("Переработка плодов и ягод", "Малая ГЭС", "Развлекательный центр")
    }
    assert counts == {
        "Переработка плодов и ягод": {"present": 5, "partial": 6, "missing": 1, "unverified": 0},
        "Малая ГЭС": {"present": 6, "partial": 4, "missing": 2, "unverified": 0},
        "Развлекательный центр": {"present": 3, "partial": 6, "missing": 2, "unverified": 1},
    }


@pytest.mark.usefixtures("client")
def test_seeded_statements_are_counted_without_the_internet(
    app: FastAPI, db_session: Session, settings: Settings
) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )
    run_jobs(app)

    fruit, hydro, store = (
        BankStatementResult.model_validate(current(db_session, title, "bank_statement"))
        for title in ("Переработка плодов и ягод", "Малая ГЭС", "Хранилище")
    )

    assert (fruit.reconciliation, fruit.empty_months, fruit.currency) == ("match", 0, "USD")
    assert fruit.form is not None
    assert fruit.form.status == "match"
    assert (hydro.reconciliation, hydro.empty_months) == ("match", 3)
    assert hydro.top_payer is not None
    assert hydro.top_payer.share_percent == 72.0
    assert hydro.form is not None
    assert hydro.form.status == "mismatch"
    assert (store.reconciliation, store.currency) == ("mismatch", "KGS")
    assert store.form is not None
    assert store.form.reason == "currency"
