from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.security import hash_password
from app.core.storage import FileStorage
from app.demo.documents import PlanFigures, files_for
from app.modules.applications import public as applications
from app.modules.auth.public import AuthService, StaffUserCreate
from app.modules.documents.public import DocumentKind, NewUpload, upload_document
from app.modules.organizations.public import OrganizationCreate, create_organization
from app.modules.portfolio import public as portfolio
from app.modules.rules.public import ReferenceIds, reference_ids
from app.modules.users.public import (
    NewUser,
    UserRead,
    UserRole,
    create_user,
    email_taken,
    get_credentials,
    get_user,
)

PROHIBITED_NONE = {
    "defense_dual_use": False,
    "gambling": False,
    "forced_or_child_labor": False,
    "political_parties": False,
}


DemoMetric = tuple[str, str, int, int]
LAGGING_METRICS: tuple[DemoMetric, ...] = (
    ("2026-Q2", "revenue", 200_000, 190_000),
    ("2026-Q2", "jobs", 20, 18),
    ("2026-Q3", "revenue", 220_000, 140_000),
    ("2026-Q3", "net_profit", 35_000, 30_000),
    ("2026-Q3", "jobs", 22, 19),
)
STEADY_METRICS: tuple[DemoMetric, ...] = (
    ("2026-Q3", "revenue", 180_000, 186_000),
    ("2026-Q3", "net_profit", 28_000, 29_500),
    ("2026-Q3", "jobs", 25, 25),
)


@dataclass(frozen=True)
class DemoApplication:
    title: str
    sector: str
    outcome: str
    requested: int = 400_000
    own: int = 600_000
    days_ago: int = 20
    source: str | None = None
    extra: dict[str, Any] = field(default_factory=dict)
    metrics: tuple[DemoMetric, ...] = ()


@dataclass(frozen=True)
class DemoCompany:
    email: str
    director: str
    legal_name: str
    inn: str
    region: str
    address: str
    applications: tuple[DemoApplication, ...]


STAFF = (
    ("admin@example.test", "Администратор Демо", "admin"),
    ("analyst1@example.test", "Айбек Аналитиков", "analyst"),
    ("analyst2@example.test", "Нургуль Аналитикова", "analyst"),
    ("board@example.test", "Эркин Правленцев", "board"),
)

COMPANIES = (
    DemoCompany(
        "agro@example.test",
        "Токтогулова Асель",
        "ОсОО «Ала-Тоо Агро»",
        "20000000000001",
        "chui",
        "Кант, ул. Демонстрационная, 1",
        (
            DemoApplication(
                "Переработка плодов и ягод",
                "agro_industry",
                "review:1",
                days_ago=30,
                source="fruit-processing",
            ),
            DemoApplication("Теплицы", "agro_industry", "draft"),
        ),
    ),
    DemoCompany(
        "energy@example.test",
        "Абдыкадыров Марат",
        "ОсОО «Нарын Энерго Плюс»",
        "20000000000002",
        "naryn",
        "Нарын, ул. Демонстрационная, 2",
        (
            DemoApplication(
                "Малая ГЭС",
                "energy",
                "review:2",
                requested=450_000,
                own=550_000,
                days_ago=25,
                source="small-hydro",
            ),
            DemoApplication(
                "Солнечная станция",
                "energy",
                "rejected",
                requested=600_000,
                own=400_000,
                days_ago=45,
            ),
        ),
    ),
    DemoCompany(
        "textile@example.test",
        "Жээнбекова Айпери",
        "ОсОО «Ош Текстиль Групп»",
        "20000000000003",
        "osh_city",
        "Ош, ул. Демонстрационная, 3",
        (
            DemoApplication("Швейное производство", "textile", "info_requested", days_ago=18),
            DemoApplication("Оптовый склад", "trade", "review", days_ago=10),
        ),
    ),
    DemoCompany(
        "tour@example.test",
        "Исаков Бакыт",
        "ОсОО «Иссык-Куль Тур»",
        "20000000000004",
        "issyk_kul",
        "Каракол, ул. Демонстрационная, 4",
        (
            DemoApplication(
                "Гостевой комплекс",
                "tourism",
                "committee",
                requested=450_000,
                own=550_000,
                days_ago=40,
            ),
            DemoApplication(
                "Развлекательный центр",
                "tourism",
                "review",
                days_ago=8,
                source="entertainment-centre",
            ),
        ),
    ),
    DemoCompany(
        "garden@example.test",
        "Мамытова Гульмира",
        "ОсОО «Чуй Сад»",
        "20000000000005",
        "chui",
        "Токмок, ул. Демонстрационная, 5",
        (
            DemoApplication(
                "Интенсивный сад",
                "horticulture",
                "approved",
                days_ago=50,
                metrics=LAGGING_METRICS,
            ),
            DemoApplication("Хранилище", "horticulture", "review", days_ago=55),
        ),
    ),
    DemoCompany(
        "pack@example.test",
        "Сатыбалдиев Улан",
        "ОсОО «Талас Пром»",
        "20000000000006",
        "talas",
        "Талас, ул. Демонстрационная, 6",
        (
            DemoApplication(
                "Цех упаковки",
                "manufacturing",
                "approved",
                days_ago=48,
                metrics=STEADY_METRICS,
            ),
            DemoApplication("Линия розлива", "manufacturing", "withdrawn", days_ago=12),
        ),
    ),
)

SUMMARY = (
    "Проект соответствует приоритетам фонда, финансовая модель реалистична, "
    "команда имеет опыт в отрасли."
)
RATIONALE = "Проект соответствует стратегии фонда и условиям профиля."
REJECTION = "Доля фонда превышает предел профиля."


class SeedError(Exception):
    pass


def _existing_user(session: Session, email: str) -> UserRead:
    credentials = get_credentials(session, email)
    user = get_user(session, credentials.id) if credentials else None
    if user is None:
        raise SeedError(email)
    return user


@dataclass
class SeedReport:
    users: int = 0
    companies: int = 0
    applications: int = 0


@dataclass(frozen=True)
class SeedContext:
    session: Session
    storage: FileStorage
    password: str
    staff: dict[str, UserRead]
    ids: ReferenceIds
    report: SeedReport


def _fields(demo: DemoApplication, ids: ReferenceIds, region: str) -> dict[str, Any]:
    return {
        "title": demo.title,
        "sector_id": ids.sectors[demo.sector],
        "project_region_id": ids.regions[region],
        "description": f"{demo.title}: синтетический проект для демонстрации. " * 5,
        "goals": "Создать рабочие места в регионе и увеличить выпуск продукции.",
        "new_jobs_count": 25,
        "planned_start_date": clock.utc_now().date() + timedelta(days=120),
        "implementation_months": 24,
        "prohibited_flags": PROHIBITED_NONE,
        "financing_type": "equity",
        "total_project_cost": demo.requested + demo.own,
        "requested_amount": demo.requested,
        "own_contribution": demo.own,
        "investment_term_months": 60,
        "current_annual_revenue": 300_000,
        "projected_annual_revenue": 900_000,
        "projected_annual_net_profit": 150_000,
        "payback_months": 48,
        "exit_strategy": "founders_buyback",
    } | demo.extra


def _staff(
    session: Session, auth: AuthService, password: str, report: SeedReport
) -> dict[str, UserRead]:
    users = {}
    for email, name, role in STAFF:
        if not email_taken(session, email):
            auth.create_staff_user(
                StaffUserCreate.model_validate(
                    {"email": email, "password": password, "full_name": name, "role": role}
                )
            )
            report.users += 1
        users[email] = _existing_user(session, email)
    session.commit()
    return users


def _attach_documents(
    context: SeedContext,
    demo: DemoApplication,
    applicant: UserRead,
    application_id: UUID,
    company: str,
) -> None:
    figures = PlanFigures(
        title=demo.title,
        company=company,
        total_cost=demo.requested + demo.own,
        requested=demo.requested,
        own=demo.own,
        jobs=25,
        revenue=900_000,
        profit=150_000,
        payback_months=48,
        term_months=60,
    )
    for file in files_for(figures, demo.source):
        upload_document(
            context.session,
            context.storage,
            applicant,
            application_id,
            NewUpload(kind=DocumentKind(file.kind), filename=file.filename, content=file.content),
        )


def _move(
    context: SeedContext, demo: DemoApplication, applicant: UserRead, company: DemoCompany
) -> None:
    session, staff, ids = context.session, context.staff, context.ids
    region = company.region
    draft = applications.create_draft(session, applicant)
    applications.update_draft(
        session,
        applicant,
        draft.id,
        applications.ApplicationUpdate.model_validate(
            {"version": draft.version, **_fields(demo, ids, region)}
        ),
    )
    if demo.outcome == "draft":
        return
    _attach_documents(context, demo, applicant, draft.id, company.legal_name)
    submitted = applications.submit(session, applicant, draft.id, consent_accepted=True)
    applications.run_prescreening(session, submitted.id)
    submitted.submitted_at = clock.utc_now() - timedelta(days=demo.days_ago)
    submitted.decision_due_at = applications.add_calendar_months(submitted.submitted_at, 2)
    session.commit()
    analyst = staff[
        "analyst2@example.test" if demo.outcome == "review:2" else "analyst1@example.test"
    ]
    board = staff["board@example.test"]
    match demo.outcome:
        case "review:1" | "review:2":
            applications.assign(session, analyst, draft.id)
        case "info_requested":
            applications.create_info_request(
                session,
                analyst,
                draft.id,
                applications.InfoRequestCreate(message="Уточните график поставки оборудования."),
            )
        case "withdrawn":
            applications.withdraw(session, applicant, draft.id, "Компания нашла другой источник")
        case "committee" | "approved" | "rejected":
            applications.write_conclusion(
                session,
                analyst,
                draft.id,
                applications.ConclusionWrite.model_validate(
                    {
                        "recommendation": "reject" if demo.outcome == "rejected" else "approve",
                        "summary": SUMMARY,
                    }
                ),
            )
            applications.send_to_committee(session, analyst, draft.id)
            if demo.outcome != "committee":
                approved = demo.outcome == "approved"
                applications.make_decision(
                    session,
                    board,
                    draft.id,
                    applications.DecisionCreate.model_validate(
                        {
                            "outcome": demo.outcome,
                            "rationale": RATIONALE if approved else REJECTION,
                            "approved_amount": demo.requested if approved else None,
                            "approved_share_percent": (
                                round(demo.requested / (demo.requested + demo.own) * 100, 2)
                                if approved
                                else None
                            ),
                        }
                    ),
                )
                if approved:
                    _portfolio_metrics(session, analyst, draft.id, demo.metrics)


def _portfolio_metrics(
    session: Session, analyst: UserRead, application_id: UUID, values: tuple[DemoMetric, ...]
) -> None:
    project = portfolio.create_project(session, application_id)
    if project is None or not values:
        return
    portfolio.save_metrics(
        session,
        analyst,
        project.id,
        portfolio.MetricsWrite(
            items=[
                portfolio.MetricWrite.model_validate(
                    {"period": period, "metric": metric, "plan_value": plan, "fact_value": fact}
                )
                for period, metric, plan, fact in values
            ]
        ),
    )


def _company(context: SeedContext, company: DemoCompany) -> None:
    session, ids, report = context.session, context.ids, context.report
    if email_taken(session, company.email):
        return
    organization = create_organization(
        session,
        OrganizationCreate.model_validate(
            {
                "legal_name": company.legal_name,
                "legal_form": "llc",
                "inn": company.inn,
                "registration_date": date(2018, 3, 1),
                "region_id": ids.regions[company.region],
                "address": company.address,
                "director_full_name": company.director,
                "contact_phone": "+996700000000",
                "contact_email": company.email,
                "employees_count": 20,
            }
        ),
    )
    created = create_user(
        session,
        NewUser(
            email=company.email,
            password_hash=hash_password(context.password),
            full_name=company.director,
            role=UserRole.APPLICANT,
            organization_id=organization.id,
        ),
    )
    session.commit()
    report.users += 1
    report.companies += 1
    applicant = _existing_user(session, created.email)
    for demo in company.applications:
        _move(context, demo, applicant, company)
        report.applications += 1


def seed(session: Session, auth: AuthService, password: str, storage: FileStorage) -> SeedReport:
    report = SeedReport()
    staff = _staff(session, auth, password, report)
    context = SeedContext(session, storage, password, staff, reference_ids(session), report)
    for company in COMPANIES:
        _company(context, company)
    return report
