from collections import Counter
from datetime import UTC, date, datetime, timedelta
from itertools import pairwise

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.storage import FileStorage
from app.modules.applications.models import (
    Application,
    Decision,
    InfoRequest,
    Meeting,
    MeetingItem,
    ReviewStage,
    Vote,
    VotingRound,
)
from app.modules.applications.stages import current_stage
from app.modules.assignments.public import Assignment
from app.modules.assistant.models import KnowledgeArticle, SupportQuestion
from app.modules.auth.public import AuthService
from app.modules.contracts.models import Contract
from app.modules.correspondence.execution import execution_report
from app.modules.correspondence.models import Letter
from app.modules.counterparties.links import CompanyLinks, list_links
from app.modules.documents.models import Document, DocumentItem, DocumentRequirement
from app.modules.integrations.models import IntegrationExchange
from app.modules.organizations.models import Organization
from app.modules.partners.public import Partner
from app.modules.portfolio.models import PortfolioProject, ProjectReport, SiteVisit, Tranche
from app.modules.portfolio.public import portfolio_summary
from app.modules.portfolio.returns import portfolio_returns
from app.modules.reports.models import GeneratedReport
from app.modules.rules.models import RuleEvaluation
from app.modules.rules.public import active_profile
from app.modules.users.models import Notification, Substitution, User
from app.modules.users.public import UserRead, get_user
from app.seed import seed


def count(session: Session, model: type[User | Organization | Application]) -> int:
    return session.scalar(select(func.count()).select_from(model)) or 0


def test_seed_builds_the_demo_story_once(db_session: Session, settings: Settings) -> None:
    auth = AuthService(db_session, settings)

    first = seed(db_session, auth, "demo-password-123", FileStorage(settings.storage_dir))
    second = seed(db_session, auth, "demo-password-123", FileStorage(settings.storage_dir))

    assert (first.users, first.companies, first.applications) == (17, 7, 15)
    assert (second.users, second.companies, second.applications) == (0, 0, 0)
    assert count(db_session, User) == 17
    assert count(db_session, Organization) == 7
    statuses = Counter(db_session.scalars(select(Application.status)))
    assert statuses == {
        "in_review": 5,
        "draft": 1,
        "info_requested": 1,
        "committee": 2,
        "approved": 4,
        "rejected": 1,
        "withdrawn": 1,
    }
    roles = Counter(db_session.scalars(select(User.role)))
    assert roles == {"applicant": 6, "analyst": 2, "board": 5, "expert": 3, "admin": 1}
    questions = Counter(db_session.scalars(select(SupportQuestion.status)))
    assert questions == {"new": 2, "answered": 1}
    articles = Counter(db_session.scalars(select(KnowledgeArticle.status)))
    assert articles == {"published": 3, "draft": 1}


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
        "business_plan": 14,
        "financial_model": 15,
        "registration_certificate": 7,
        "charter": 7,
        "other": 11,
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
    assert len(set(descriptions)) == len(applications) == 15
    assert len(set(goals)) == 15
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
    assert len(overall) == 12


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
        "Оптовый склад": "committee",
        "Гостевой комплекс": "committee",
        "Развлекательный центр": "concept",
        "Хранилище": "screening",
        "Мастерская войлока": "screening",
    }
    assert stages["Швейное производство"].paused_at is not None
    assert stages["Хранилище"].due_at < now
    assert all(stage.due_at > now for title, stage in stages.items() if title != "Хранилище")
    assert [stage.stage_code for stage in returned] == ["appraisal"]
    assert date(2027, 3, 8) in active_profile(db_session).config.holidays


def test_seed_keeps_the_overdue_stage_during_holidays(
    db_session: Session, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    now = datetime(2026, 12, 30, 8, tzinfo=UTC)
    monkeypatch.setattr(clock, "utc_now", lambda: now)

    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )

    application_id = db_session.scalars(
        select(Application.id).where(Application.title == "Хранилище")
    ).one()
    stage = current_stage(db_session, application_id)
    assert stage is not None
    assert timedelta(days=4) < now - stage.due_at < timedelta(days=7)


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
    assert statuses[("Оптовый склад", "business_plan")] == "accepted"
    assert statuses[("Хранилище", "business_plan")] == "received"
    assert list(model_versions) == [1, 2]


def test_seed_leaves_open_and_finished_votes(db_session: Session, settings: Settings) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )

    rows = db_session.execute(
        select(Application.title, VotingRound.result, func.count(Vote.id))
        .join(VotingRound, VotingRound.application_id == Application.id)
        .outerjoin(Vote, Vote.round_id == VotingRound.id)
        .group_by(Application.title, VotingRound.result)
    ).all()
    protocols = db_session.scalars(select(GeneratedReport.kind)).all()
    board = db_session.scalars(select(User.id).where(User.email == "board@example.test")).one()
    open_votes = db_session.scalars(
        select(Vote.voter_id)
        .join(VotingRound, VotingRound.id == Vote.round_id)
        .where(VotingRound.closed_at.is_(None))
    ).all()

    assert {title: (result, votes) for title, result, votes in rows} == {
        "Гостевой комплекс": (None, 2),
        "Оптовый склад": (None, 0),
        "Интенсивный сад": ("approved", 3),
        "Цех упаковки": ("approved", 3),
        "Трикотажная линия": ("approved", 3),
        "Юрточный городок": ("approved", 3),
        "Солнечная станция": ("rejected", 3),
    }
    assert board not in open_votes
    assert list(protocols) == ["board_protocol"] * 5


def test_seed_gives_finished_stages_a_believable_length(
    db_session: Session, settings: Settings
) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )

    garden = db_session.scalars(
        select(Application).where(Application.title == "Интенсивный сад")
    ).one()
    stages = db_session.scalars(
        select(ReviewStage)
        .where(ReviewStage.application_id == garden.id)
        .order_by(ReviewStage.position)
    ).all()

    assert garden.submitted_at == stages[0].started_at
    for earlier, later in pairwise(stages):
        assert earlier.finished_at == later.started_at
    assert all(
        stage.finished_at is not None and (stage.finished_at - stage.started_at).days >= 3
        for stage in stages
    )


def test_demo_meetings_cover_the_past_and_the_future(
    db_session: Session, settings: Settings
) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )

    meetings = db_session.scalars(select(Meeting).order_by(Meeting.number)).all()
    items = db_session.scalars(select(MeetingItem)).all()
    dissents = db_session.scalars(select(Vote.dissent).where(Vote.dissent.is_not(None))).all()
    assert [(item.number, item.status) for item in meetings] == [(1, "held"), (2, "planned")]
    assert meetings[1].held_at > clock.utc_now()
    assert len(items) == 4
    assert sorted(item.round_position or 0 for item in items) == [0, 0, 1, 1]
    assert len(dissents) == 1


def test_seed_shows_a_signed_and_a_waiting_contract(
    db_session: Session, settings: Settings
) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )

    contracts = db_session.scalars(select(Contract))
    found = Counter((row.kind, row.version_no, row.status) for row in contracts)

    assert found == {
        ("investment", 1, "cancelled"): 1,
        ("investment", 2, "signed"): 1,
        ("shareholders", 1, "approved"): 1,
        ("investment", 1, "on_approval"): 1,
        ("investment", 1, "signed"): 2,
    }


def test_the_monitored_project_has_a_year_behind_it(
    db_session: Session, settings: Settings
) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )

    project = db_session.scalars(
        select(PortfolioProject).where(PortfolioProject.title == "Трикотажная линия")
    ).one()
    reports = db_session.scalars(
        select(ProjectReport)
        .where(ProjectReport.project_id == project.id)
        .order_by(ProjectReport.period)
    ).all()
    tranches = db_session.scalars(
        select(Tranche.status).where(Tranche.project_id == project.id).order_by(Tranche.position)
    ).all()
    application = db_session.get_one(Application, project.application_id)
    analyst_id = db_session.scalars(
        select(User.id).where(User.email == "analyst1@example.test")
    ).one()
    visits = db_session.scalars(
        select(func.count()).select_from(SiteVisit).where(SiteVisit.project_id == project.id)
    ).one()

    assert (clock.utc_now().date() - project.investment_date).days in range(404, 407)
    assert application.submitted_at is not None
    assert application.decided_at is not None
    assert application.submitted_at < application.decided_at
    assert len(reports) >= 4
    assert {report.status for report in reports[:-1]} == {"accepted"}
    assert reports[-1].status == "submitted"
    assert list(tranches) == ["paid", "paid", "requested"]
    assert visits == 2
    analyst = get_user(db_session, analyst_id)
    assert analyst is not None
    returns = {
        item.title: (item.basis, item.moic) for item in portfolio_returns(db_session, analyst).items
    }
    assert returns["Трикотажная линия"] == ("estimate", 1.82)
    assert returns["Юрточный городок"] == ("actual", 1.46)
    assert returns["Цех упаковки"] == ("none", None)
    lagging = {item.title: item.signals for item in portfolio_summary(db_session).with_signals}
    assert lagging["Трикотажная линия"] > 0


def test_the_demo_office_has_letters_and_assignments_in_every_state(
    db_session: Session, settings: Settings
) -> None:
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )

    letters = Counter(
        (row.direction, row.status) for row in db_session.scalars(select(Letter)).all()
    )
    work = Counter(row.status for row in db_session.scalars(select(Assignment)).all())
    board = db_session.scalars(select(User).where(User.email == "board@example.test")).one()
    report = execution_report(db_session, UserRead.model_validate(board), None, None)

    assert letters == {
        ("incoming", "done"): 1,
        ("incoming", "in_work"): 1,
        ("incoming", "filed"): 1,
        ("incoming", "registered"): 1,
        ("outgoing", "sent"): 1,
        ("outgoing", "on_approval"): 1,
    }
    assert work == {"accepted": 1, "open": 2, "done": 1}
    assert (report.received, report.done_on_time, report.overdue, report.sent) == (4, 1, 1, 1)
    assert db_session.scalar(select(func.count()).select_from(Substitution)) == 1
    assert [
        (row.system, row.simulated) for row in db_session.scalars(select(IntegrationExchange))
    ] == [("company_registry", True)]


def test_the_demo_shows_company_links_and_partners(db_session: Session, settings: Settings) -> None:
    auth = AuthService(db_session, settings)
    seed(db_session, auth, "demo-password-123", FileStorage(settings.storage_dir))
    user = db_session.scalars(select(User).where(User.email == "analyst1@example.test")).one()
    analyst = UserRead.model_validate(user)

    def links(title: str) -> CompanyLinks:
        application = db_session.scalars(select(Application).where(Application.title == title))
        return list_links(db_session, analyst, application.one().id)

    [shared] = links("Переработка плодов и ягод").items
    assert shared.participant.name == "Бекмуратов Эрнис"
    assert [item.relation for item in shared.other.relations] == ["founder", "manager"]
    [member] = links("Оптовый склад").members
    assert member.member_name == "Данияр Голосов"
    states = Counter(db_session.scalars(select(Partner.status)))
    assert states == {"accredited": 3, "applied": 1, "suspended": 1}
