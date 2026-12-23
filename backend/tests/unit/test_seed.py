from collections import Counter
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.storage import FileStorage
from app.modules.applications.models import Application, Decision, InfoRequest, ReviewStage
from app.modules.applications.stages import current_stage
from app.modules.auth.public import AuthService
from app.modules.documents.models import Document, DocumentItem, DocumentRequirement
from app.modules.organizations.models import Organization
from app.modules.rules.models import RuleEvaluation
from app.modules.rules.public import active_profile
from app.modules.users.models import Notification, User
from app.seed import seed


def count(session: Session, model: type[User | Organization | Application]) -> int:
    return session.scalar(select(func.count()).select_from(model)) or 0


def test_seed_builds_the_demo_story_once(db_session: Session, settings: Settings) -> None:
    auth = AuthService(db_session, settings)

    first = seed(db_session, auth, "demo-password-123", FileStorage(settings.storage_dir))
    second = seed(db_session, auth, "demo-password-123", FileStorage(settings.storage_dir))

    assert (first.users, first.companies, first.applications) == (10, 6, 12)
    assert (second.users, second.companies, second.applications) == (0, 0, 0)
    assert count(db_session, User) == 10
    assert count(db_session, Organization) == 6
    statuses = Counter(db_session.scalars(select(Application.status)))
    assert statuses == {
        "in_review": 5,
        "draft": 1,
        "info_requested": 1,
        "committee": 1,
        "approved": 2,
        "rejected": 1,
        "withdrawn": 1,
    }
    roles = Counter(db_session.scalars(select(User.role)))
    assert roles == {"applicant": 6, "analyst": 2, "board": 1, "admin": 1}


def test_seed_spreads_deadlines_and_keeps_side_records(
    db_session: Session, settings: Settings
) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )

    storage = db_session.scalars(select(Application).where(Application.title == "Хранилище")).one()
    rejected = db_session.scalars(select(Decision).where(Decision.outcome == "rejected")).one()
    assert storage.decision_due_at is not None
    assert storage.submitted_at is not None
    assert (storage.decision_due_at - storage.submitted_at).days >= 59
    assert rejected.approved_amount is None
    assert db_session.scalar(select(func.count()).select_from(InfoRequest)) == 2
    assert (db_session.scalar(select(func.count()).select_from(Notification)) or 0) > 0


def test_submitted_demo_applications_have_documents(
    db_session: Session, settings: Settings
) -> None:
    storage = FileStorage(settings.storage_dir)
    seed(db_session, AuthService(db_session, settings), "demo-password-123", storage)

    kinds = Counter(db_session.scalars(select(Document.kind)))
    draft = db_session.scalars(select(Application).where(Application.status == "draft")).one()
    hydro = db_session.scalars(select(Application).where(Application.title == "Малая ГЭС")).one()
    plan = db_session.scalars(
        select(Document).where(
            Document.application_id == hydro.id, Document.kind == "business_plan"
        )
    ).one()
    assert kinds == {
        "business_plan": 11,
        "financial_model": 12,
        "registration_certificate": 4,
        "charter": 4,
        "other": 4,
    }
    assert (
        db_session.scalars(select(Document).where(Document.application_id == draft.id)).all() == []
    )
    assert b"520,000 USD" in storage.read(plan.storage_key)


def test_every_demo_project_has_its_own_story(db_session: Session, settings: Settings) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )

    applications = db_session.scalars(select(Application)).all()
    descriptions = [application.description or "" for application in applications]
    goals = [application.goals or "" for application in applications]
    assert len(set(descriptions)) == len(applications) == 12
    assert len(set(goals)) == 12
    assert all(len(text) >= 200 for text in descriptions)
    assert all(len(text) >= 50 for text in goals)
    assert not [text for text in descriptions if "синтетический проект" in text]


def test_demo_applications_pass_the_new_rules_except_the_intended_refusal(
    db_session: Session, settings: Settings
) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )

    latest: dict[str | None, RuleEvaluation] = {}
    rows = db_session.execute(
        select(Application.title, RuleEvaluation)
        .join(RuleEvaluation, RuleEvaluation.application_id == Application.id)
        .order_by(RuleEvaluation.created_at)
    )
    for title, evaluation in rows:
        latest[title] = evaluation
    overall = {title: evaluation.overall for title, evaluation in latest.items()}

    assert overall.pop("Солнечная станция") == "not_eligible"
    assert overall.pop("Оптовый склад") == "eligible_with_warnings"
    assert set(overall.values()) == {"eligible"}
    assert len(overall) == 9


def test_seed_spreads_applications_over_review_stages(
    db_session: Session, settings: Settings
) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )
    now = clock.utc_now()

    stages = {}
    for title, application_id in db_session.execute(select(Application.title, Application.id)):
        stage = current_stage(db_session, application_id)
        if stage is not None:
            stages[title] = stage
    returned = db_session.scalars(
        select(ReviewStage).where(ReviewStage.outcome == "returned")
    ).all()

    assert {title: stage.stage_code for title, stage in stages.items()} == {
        "Переработка плодов и ягод": "appraisal",
        "Малая ГЭС": "concept",
        "Швейное производство": "screening",
        "Оптовый склад": "screening",
        "Гостевой комплекс": "committee",
        "Развлекательный центр": "concept",
        "Хранилище": "screening",
    }
    assert stages["Швейное производство"].paused_at is not None
    assert stages["Хранилище"].due_at < now
    assert all(stage.due_at > now for title, stage in stages.items() if title != "Хранилище")
    assert [stage.stage_code for stage in returned] == ["appraisal"]
    assert date(2027, 3, 8) in active_profile(db_session).config.holidays


def test_seed_reviews_documents_of_the_two_assigned_applications(
    db_session: Session, settings: Settings
) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )

    rows = db_session.execute(
        select(Application.title, DocumentRequirement.code, DocumentItem.status)
        .join(DocumentItem, DocumentItem.application_id == Application.id)
        .join(DocumentRequirement, DocumentRequirement.id == DocumentItem.requirement_id)
        .where(DocumentRequirement.code.in_(["business_plan", "financial_model"]))
    ).all()
    statuses = {(title, code): status for title, code, status in rows}
    model_versions = db_session.scalars(
        select(Document.version_no)
        .join(Application, Application.id == Document.application_id)
        .where(Application.title == "Малая ГЭС", Document.kind == "financial_model")
        .order_by(Document.version_no)
    ).all()

    assert statuses[("Переработка плодов и ягод", "business_plan")] == "accepted"
    assert statuses[("Переработка плодов и ягод", "financial_model")] == "accepted"
    assert statuses[("Малая ГЭС", "business_plan")] == "accepted"
    assert statuses[("Малая ГЭС", "financial_model")] == "received"
    assert statuses[("Оптовый склад", "business_plan")] == "received"
    assert list(model_versions) == [1, 2]
