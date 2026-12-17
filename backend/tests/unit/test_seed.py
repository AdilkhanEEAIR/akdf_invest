from collections import Counter

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.storage import FileStorage
from app.modules.applications.models import Application, Decision, InfoRequest
from app.modules.auth.public import AuthService
from app.modules.documents.models import Document
from app.modules.organizations.models import Organization
from app.modules.rules.models import RuleEvaluation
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
    assert db_session.scalar(select(func.count()).select_from(InfoRequest)) == 1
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
    assert kinds == {"business_plan": 11, "financial_model": 11}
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
