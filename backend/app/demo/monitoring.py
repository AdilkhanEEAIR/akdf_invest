from dataclasses import dataclass
from datetime import timedelta
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.storage import FileStorage
from app.demo.pdf import build_scan_pdf
from app.demo.pictures import site_picture
from app.demo.timeline import read_notifications, stamp
from app.modules.portfolio import public as portfolio
from app.modules.users.public import UserRead

FIRST_VISIT = "Цех построен, крыша закончена. Четыре вязальные машины на складе, монтаж не начат."
SECOND_VISIT = (
    "Машины работают в одну смену вместо двух: не хватает операторов. "
    "Компания договорилась об обучении с профессиональным лицеем."
)
REMARK = "Выручка указана вместе с НДС. Пришлите сумму без налога."
EXCUSE = "Запустили только одну смену, поэтому выручка ниже плана."
TAX = 112


@dataclass(frozen=True)
class People:
    applicant: UserRead
    analyst: UserRead
    member: UserRead


@dataclass(frozen=True)
class Scene:
    session: Session
    storage: FileStorage
    people: People
    project_id: UUID

    def as_user(self, user: UserRead) -> portfolio.ProjectContext:
        return portfolio.ProjectContext(user, self.session, self.storage)


def _obligation(
    scene: Scene, title: str, kind: str, due_in: int, period: str | None = None
) -> UUID:
    due_on = portfolio.fund_today(scene.session) + timedelta(days=due_in)
    data = portfolio.ObligationWrite.model_validate(
        {"title": title, "kind": kind, "period": period, "due_on": due_on}
    )
    return portfolio.create_obligation(
        scene.session, scene.people.analyst, scene.project_id, data
    ).id


def _fulfil(scene: Scene, obligation_id: UUID, days_ago: int) -> None:
    proof = portfolio.Upload("podtverzhdenie.pdf", build_scan_pdf(1))
    portfolio.submit_obligation(scene.as_user(scene.people.applicant), obligation_id, proof, None)
    accept = portfolio.ObligationReview.model_validate({"action": "accept"})
    portfolio.review_obligation(scene.session, scene.people.analyst, obligation_id, accept)
    moment = clock.utc_now() - timedelta(days=days_ago)
    stamp(scene.session, "obligations", obligation_id, submitted_at=moment, closed_at=moment)


def obligations_story(scene: Scene) -> None:
    pledge = _obligation(scene, "Заключить договор залога оборудования", "before_funding", -395)
    account = _obligation(scene, "Открыть отдельный счёт проекта", "before_funding", -400)
    _fulfil(scene, pledge, 396)
    _fulfil(scene, account, 402)
    _obligation(scene, "Прислать выписку по счёту проекта", "recurring", -9, "quarter")
    _obligation(scene, "Продлить страховку оборудования", "one_time", 24)


def tranches_story(scene: Scene, parts: tuple[tuple[int, str, int], ...]) -> None:
    session, people = scene.session, scene.people
    day = portfolio.fund_today(session)
    for amount, purpose, days_ago in parts:
        data = portfolio.TrancheWrite(
            amount=amount, purpose=purpose, planned_on=day - timedelta(days=days_ago)
        )
        tranche = portfolio.create_tranche(session, people.analyst, scene.project_id, data)
        if days_ago < 0:
            continue
        portfolio.request_tranche(session, people.applicant, tranche.id)
        yes = portfolio.TrancheDecide(approve=True)
        portfolio.decide_tranche(session, people.member, tranche.id, yes)
        paid = portfolio.TranchePay(paid_on=day - timedelta(days=days_ago))
        portfolio.pay_tranche(session, people.analyst, tranche.id, paid)


def request_next_tranche(scene: Scene) -> None:
    items = portfolio.list_tranches(scene.session, scene.people.applicant, scene.project_id).items
    waiting = next(item for item in items if item.status == "planned")
    portfolio.request_tranche(scene.session, scene.people.applicant, waiting.id)


def visits_story(scene: Scene) -> None:
    day = portfolio.fund_today(scene.session)
    analyst = scene.as_user(scene.people.analyst)
    for days_ago, findings, ready in ((250, FIRST_VISIT, False), (40, SECOND_VISIT, True)):
        data = portfolio.VisitWrite(
            day - timedelta(days=days_ago), "Аналитик фонда, директор компании", findings
        )
        photo = portfolio.Upload("site.png", site_picture(ready=ready))
        portfolio.create_visit(analyst, scene.project_id, data, [photo])


@dataclass(frozen=True)
class Quarter:
    plan: tuple[int, int, int]
    fact: tuple[int, int, int]


QUARTERS = (
    Quarter((40_000, 0, 8), (38_000, -6_000, 8)),
    Quarter((90_000, 8_000, 16), (84_000, 5_500, 15)),
    Quarter((140_000, 18_000, 22), (131_000, 15_800, 20)),
    Quarter((190_000, 28_000, 25), (128_000, 11_000, 18)),
    Quarter((210_000, 31_000, 25), (142_000, 13_500, 19)),
)


def _plans(scene: Scene, periods: list[str]) -> None:
    items = [
        portfolio.MetricWrite.model_validate(
            {"period": period, "metric": metric, "plan_value": value}
        )
        for period, quarter in zip(periods, QUARTERS, strict=False)
        for metric, value in zip(("revenue", "net_profit", "jobs"), quarter.plan, strict=True)
    ]
    portfolio.save_metrics(
        scene.session, scene.people.analyst, scene.project_id, portfolio.MetricsWrite(items=items)
    )


def _send(scene: Scene, report_id: UUID, fact: tuple[int, int, int], comment: str | None) -> None:
    figures = portfolio.ReportFigures(*fact, comment)
    applicant = scene.as_user(scene.people.applicant)
    portfolio.submit_report(applicant, report_id, figures, None)


def _review(scene: Scene, report_id: UUID, note: str | None = None) -> None:
    data = portfolio.ReportReview(accept=note is None, note=note)
    portfolio.review_report(scene.session, scene.people.analyst, report_id, data)


def reports_story(scene: Scene) -> None:
    session = scene.session
    portfolio.open_reports(session, scene.project_id)
    found = portfolio.list_reports(session, scene.people.analyst, scene.project_id).items
    reports = sorted(found, key=lambda item: item.period)[: len(QUARTERS)]
    _plans(scene, [report.period for report in reports])
    *finished, latest = zip(reports, QUARTERS, strict=False)
    for report, quarter in finished:
        _send(scene, report.id, quarter.fact, None)
        _review(scene, report.id)
        moment = clock.utc_now() - (portfolio.fund_today(session) - report.due_on)
        sent, checked = moment - timedelta(days=9), moment - timedelta(days=6)
        stamp(session, "project_reports", report.id, submitted_at=sent, checked_at=checked)
    report, quarter = latest
    revenue, profit, jobs = quarter.fact
    _send(scene, report.id, (revenue * TAX // 100, profit, jobs), None)
    _review(scene, report.id, REMARK)


def answer_last_report(scene: Scene) -> None:
    found = portfolio.list_reports(scene.session, scene.people.applicant, scene.project_id).items
    report = next(item for item in found if item.status == "returned")
    quarter = QUARTERS[min(len(found), len(QUARTERS)) - 1]
    _send(scene, report.id, quarter.fact, EXCUSE)


def exit_plan_story(scene: Scene) -> None:
    day = portfolio.fund_today(scene.session)
    payments = [
        {"due_on": day.replace(year=day.year + years, day=1), "amount": 150_000}
        for years in (1, 2, 3, 4)
    ]
    data = portfolio.ExitPlanWrite.model_validate(
        {
            "way": "founders_buyback",
            "planned_on": payments[-1]["due_on"],
            "note": "Учредители выкупают долю фонда равными частями раз в год.",
            "payments": payments,
        }
    )
    portfolio.save_exit_plan(scene.session, scene.people.analyst, scene.project_id, data)


CAMP_FLOWS = (
    ("dividend", 800, 12_000, "По итогам первого сезона"),
    ("dividend", 435, 21_000, "По итогам второго сезона"),
    ("buyout", 65, 318_000, "Учредители выкупили долю фонда целиком"),
)


def finished_story(scene: Scene, application_id: UUID) -> None:
    session, analyst = scene.session, scene.people.analyst
    day = portfolio.fund_today(session)
    tranches_story(scene, ((240_000, "Юрты, кухня и причал", 1190),))
    for kind, days_ago, amount, note in CAMP_FLOWS:
        flow = portfolio.CashflowWrite.model_validate(
            {
                "kind": kind,
                "paid_on": day - timedelta(days=days_ago),
                "amount": amount,
                "note": note,
            }
        )
        portfolio.add_cashflow(session, analyst, scene.project_id, flow)
    exited = portfolio.ExitWrite(
        exited_at=day - timedelta(days=65),
        exit_note="Учредители выкупили долю раньше срока, обязательства выполнены.",
    )
    portfolio.exit_project(session, analyst, scene.project_id, exited)
    read_notifications(session, application_id)


def monitored_story(scene: Scene, application_id: UUID) -> None:
    obligations_story(scene)
    tranches_story(
        scene,
        (
            (200_000, "Аванс за вязальные машины", 390),
            (130_000, "Ремонт цеха и подключение к сетям", 210),
            (70_000, "Вторая смена: оборотные средства", -12),
        ),
    )
    visits_story(scene)
    exit_plan_story(scene)
    reports_story(scene)
    read_notifications(scene.session, application_id)
    answer_last_report(scene)
    request_next_tranche(scene)


def planned_story(scene: Scene) -> None:
    _obligation(scene, "Заключить договор залога саженцев и техники", "before_funding", 14)
    tranches_story(
        scene,
        (
            (250_000, "Саженцы и капельный полив", -20),
            (150_000, "Холодильная камера", -160),
        ),
    )
