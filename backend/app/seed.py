from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.security import hash_password
from app.core.storage import FileStorage
from app.core.workdays import add_working_days, local_date
from app.demo.articles import demo_articles
from app.demo.contracts import old_story, signed_story, waiting_story
from app.demo.documents import DemoFile, PlanFigures, committee_files, files_for
from app.demo.financial import ModelKind
from app.demo.holidays import KYRGYZ_HOLIDAYS_2027
from app.demo.monitoring import (
    People,
    Scene,
    finished_story,
    monitored_story,
    planned_story,
)
from app.demo.office import Office, office_story
from app.demo.partners import partner_story
from app.demo.pdf import build_scan_pdf
from app.demo.statements import STATEMENTS
from app.demo.timeline import move_back, read_notifications
from app.modules.applications import public as applications
from app.modules.assistant import public as assistant
from app.modules.auth.public import AuthService, StaffUserCreate
from app.modules.documents import public as documents
from app.modules.organizations.public import (
    OrganizationCreate,
    OrganizationUpdate,
    create_organization,
    update_organization,
)
from app.modules.portfolio import public as portfolio
from app.modules.reports.public import ReportKind, request_report
from app.modules.rules.public import (
    FundProfileWrite,
    ReferenceIds,
    VotingConfig,
    read_profile,
    reference_ids,
    save_profile,
)
from app.modules.users.public import (
    NewUser,
    UserLocale,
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


DemoVote = tuple[str, str | None, str | None]


@dataclass(frozen=True)
class DemoContact:
    kind: str
    days_ago: int
    participants: str
    summary: str
    next_step: str | None = None
    due_in_days: int = 0
    done: bool = False


@dataclass(frozen=True)
class DemoOpinion:
    expertise: str
    question: str
    verdict: str | None = None
    body: str | None = None
    due_in_days: int = 5


@dataclass(frozen=True)
class DemoApplication:
    title: str
    sector: str
    outcome: str
    requested: int = 400_000
    own: int = 600_000
    days_ago: int = 20
    source: str | None = None
    model: ModelKind = "healthy"
    stage: str | None = None
    returned_from: str | None = None
    overdue_days: int = 0
    votes: tuple[DemoVote | None, ...] = ()
    extra: dict[str, Any] = field(default_factory=dict)
    metrics: tuple[DemoMetric, ...] = ()
    contacts: tuple[DemoContact, ...] = ()
    opinions: tuple[DemoOpinion, ...] = ()


@dataclass(frozen=True)
class DemoCompany:
    email: str
    director: str
    legal_name: str
    inn: str
    region: str
    address: str
    applications: tuple[DemoApplication, ...]


BOARD = (
    ("board@example.test", "Эркин Член правления", "board"),
    ("board2@example.test", "Айжан Член правления", "board"),
    ("board3@example.test", "Бакыт Член правления", "board"),
    ("board4@example.test", "Гүлнара Член правления", "board"),
    ("board5@example.test", "Данияр Голосов", "board"),
)
DEMO_QUORUM = 3
IN_FAVOUR: DemoVote = ("for", None, None)
APPROVING: tuple[DemoVote | None, ...] = (IN_FAVOUR, IN_FAVOUR, IN_FAVOUR)
REJECTING: tuple[DemoVote | None, ...] = (
    ("against", "low_contribution", "Собственный вклад 40%, фонд просит не меньше 51%."),
    ("against", "unproven_returns", None),
    ("abstain", None, None),
)

EXPERTS = {
    "legal": ("expert.legal@example.test", "Жаныл Юрист"),
    "risk": ("expert.risk@example.test", "Тимур Риск-эксперт"),
    "valuation": ("expert.valuation@example.test", "Салтанат Оценщик"),
}
FRUIT_OPINIONS = (
    DemoOpinion(
        "legal",
        "Проверьте право на землю под цехом и согласие собственников на долю фонда.",
        "positive",
        "Участок принадлежит компании, обременений в представленных документах нет. "
        "Решение участников о входе фонда принято единогласно. Препятствий не вижу.",
    ),
)
HYDRO_OPINIONS = (
    DemoOpinion(
        "legal",
        "Хватает ли разрешений на воду и подключение к сети?",
        "with_remarks",
        "Разрешение на водопользование действует до конца 2028 года, срок проекта дольше. "
        "До сделки нужно письмо о продлении. Договор на подключение к сети представлен.",
    ),
    DemoOpinion(
        "valuation", "Проверьте стоимость оборудования: в плане она выше рынка.", due_in_days=3
    ),
)
RESORT_OPINIONS = (
    DemoOpinion(
        "risk",
        "Оцените сезонность и загрузку вне лета.",
        "negative",
        "План держится на загрузке 70% круглый год. Вне сезона на побережье заполнена "
        "примерно четверть мест, при такой загрузке проект не окупается за срок инвестиции.",
    ),
    DemoOpinion(
        "legal",
        "Проверьте участок в прибрежной зоне.",
        "with_remarks",
        "Участок в аренде до 2045 года. Нужно подтверждение, что застройка не попадает "
        "в водоохранную полосу озера.",
    ),
)

STAFF = (
    ("admin@example.test", "Администратор Демо", "admin"),
    ("analyst1@example.test", "Айбек Аналитик", "analyst"),
    ("analyst2@example.test", "Нургуль Аналитик", "analyst"),
    *BOARD,
)

DemoOwner = tuple[str, float, bool]
OWNERS: dict[str, tuple[DemoOwner, ...]] = {
    "agro@example.test": (
        ("Токтогулова Асель", 60, True),
        ("Осмонов Нурбек", 25, True),
        ("Бекмуратов Эрнис", 15, True),
    ),
    "energy@example.test": (
        ("Абдыкадыров Марат", 51, True),
        ("ОсОО «Вымышленная Энергия»", 49, False),
    ),
    "textile@example.test": (
        ("Жээнбекова Айпери", 90, True),
        ("Голосов Данияр", 10, True),
    ),
    "tour@example.test": (
        ("Исаков Бакыт", 70, True),
        ("Исакова Жылдыз", 30, True),
    ),
    "garden@example.test": (
        ("Мамытова Гульмира", 55.5, True),
        ("Мамытов Эрлан", 44.5, True),
    ),
    "pack@example.test": (("Бекмуратов Эрнис", 100, True),),
}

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
                stage="appraisal",
                opinions=FRUIT_OPINIONS,
                contacts=(
                    DemoContact(
                        "visit",
                        6,
                        "Главный технолог, начальник склада",
                        "Осмотрели цех и холодильный склад, оборудование соответствует смете.",
                        "Запросить фотографии склада",
                        3,
                        done=True,
                    ),
                    DemoContact(
                        "call",
                        1,
                        "Токтогулова Асель, директор",
                        "Уточнили срок поставки линии заморозки: март 2027 года.",
                        "Получить договор поставки линии",
                        2,
                    ),
                ),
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
                opinions=HYDRO_OPINIONS,
                model="weak",
                stage="concept",
                returned_from="appraisal",
            ),
            DemoApplication(
                "Солнечная станция",
                "energy",
                "rejected",
                requested=600_000,
                own=400_000,
                days_ago=45,
                votes=REJECTING,
                model="weak",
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
            DemoApplication("Оптовый склад", "other", "committee", days_ago=10),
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
                votes=(None, IN_FAVOUR, IN_FAVOUR),
                opinions=RESORT_OPINIONS,
            ),
            DemoApplication(
                "Развлекательный центр",
                "tourism",
                "review",
                days_ago=8,
                source="entertainment-centre",
                model="broken",
                stage="concept",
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
                votes=APPROVING,
            ),
            DemoApplication("Хранилище", "horticulture", "review", days_ago=55, overdue_days=5),
        ),
    ),
    DemoCompany(
        "pack@example.test",
        "Бекмуратов Эрнис",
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
                votes=APPROVING,
            ),
            DemoApplication("Линия розлива", "agro_industry", "withdrawn", days_ago=12),
        ),
    ),
)

MONITORED = "Трикотажная линия"
MONITORED_DAYS = 405
FINISHED = "Юрточный городок"
FINISHED_DAYS = 1200
HISTORY: tuple[tuple[str, DemoApplication, int], ...] = (
    (
        "textile@example.test",
        DemoApplication(MONITORED, "textile", "approved", days_ago=52, votes=APPROVING),
        MONITORED_DAYS,
    ),
    (
        "tour@example.test",
        DemoApplication(
            FINISHED,
            "tourism",
            "approved",
            requested=240_000,
            own=360_000,
            days_ago=44,
            votes=APPROVING,
        ),
        FINISHED_DAYS,
    ),
)
WALK_IN = DemoApplication("Мастерская войлока", "textile", "review:1", 200_000, 300_000)
WALK_IN_COMPANY = {
    "legal_name": "ОсОО «Нарын Войлок»",
    "legal_form": "llc",
    "inn": "20000000000007",
    "registration_date": "2019-05-14",
    "address": "Нарын, ул. Демонстрационная, 7",
    "director_full_name": "Абдылдаева Нуриза",
    "contact_phone": "+996700000007",
    "contact_email": "felt@example.test",
    "employees_count": 6,
    "founders": [{"full_name": "Абдылдаева Нуриза", "share_percent": 100, "is_beneficiary": True}],
    "managers": [{"full_name": "Абдылдаева Нуриза", "position": "Директор"}],
}

SUMMARY = (
    "Проект соответствует приоритетам фонда, финансовая модель реалистична, "
    "команда имеет опыт в отрасли."
)
RATIONALE = "Проект соответствует стратегии фонда и условиям профиля."
MAX_SHARE_PERCENT = 49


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
    projects: dict[str, UUID] = field(default_factory=dict)


STORIES: dict[str, tuple[str, str]] = {
    "Юрточный городок": (
        "Летний городок из двадцати юрт на южном берегу Иссык-Куля: кухня, душевые, небольшой "
        "причал и прокат велосипедов. Гости приезжают с июня по сентябрь через туристические "
        "агентства, с двумя из них подписаны договоры на сезон. Земля в аренде у местного "
        "самоуправления, подъездная дорога уже есть.",
        "Принимать 1 500 гостей за сезон и дать сезонную работу 25 жителям соседних сёл.",
    ),
    "Мастерская войлока": (
        "Мастерская по выпуску войлочных ковров, тапочек и сувениров в Нарыне. Шерсть закупают у "
        "местных хозяйств, работу ведут мастерицы, которые сейчас трудятся по домам. Проекту нужны "
        "помещение, валяльная машина и сушильная камера, чтобы брать крупные заказы магазинов и "
        "гостиниц круглый год.",
        "Собрать мастериц в одном цехе, создать 25 постоянных мест и выйти на заказы гостиниц.",
    ),
    "Трикотажная линия": (
        "Линия по выпуску школьного трикотажа в Оше: четыре вязальные машины, участок пошива и "
        "утюжки. Пряжа поставляется по годовому договору, готовые изделия покупают городские "
        "магазины и школы области. Сейчас школьный трикотаж привозят из соседних стран, местного "
        "производителя такого объёма в городе нет.",
        "Выпускать 60 тысяч изделий в год и создать 25 рабочих мест за первые два года работы.",
    ),
    "Переработка плодов и ягод": (
        "Завод в Чуйской области перерабатывает яблоки, абрикосы и ягоды в замороженные "
        "фрукты, пюре и сушёные снеки. Сырьё закупаем примерно у трёхсот фермерских хозяйств "
        "Чуйской долины, которым сейчас некуда сдавать урожай в сезон. Готовую продукцию "
        "продаём торговым сетям Бишкека и молочным производителям, часть отправляем в "
        "Казахстан. Деньги фонда пойдут на линию заморозки, сушильные камеры и холодильный "
        "склад.",
        (
            "Перерабатывать урожай, который сейчас теряется, создать постоянные рабочие места и "
            "заменить часть импортных фруктовых полуфабрикатов."
        ),
    ),
    "Теплицы": (
        "Круглогодичный тепличный комплекс под Кантом площадью два гектара для огурцов, "
        "томатов и зелени. Отопление от собственной котельной, полив капельный, климат в "
        "теплицах регулируется автоматически. Продукцию планируем продавать сетевым магазинам "
        "Бишкека зимой, когда местных овощей мало, а ввозные стоят дорого.",
        (
            "Дать покупателям местные овощи зимой и создать рабочие места для жителей Кантского "
            "района, прежде всего для женщин."
        ),
    ),
    "Малая ГЭС": (
        "Малая деривационная ГЭС на горной реке в Нарынской области. Станция работает без "
        "плотины: часть воды идёт по трубопроводу к турбинам и возвращается в русло. "
        "Электроэнергию продаём в сеть по договору с распределительной компанией, в первую "
        "очередь она закрывает зимний дефицит в отдалённых сёлах. Компания уже строит линии "
        "электропередачи и подстанции для местных самоуправлений.",
        (
            "Сократить зимние отключения электричества в сёлах района, получить стабильную выручку "
            "от продажи энергии и обучить местных специалистов обслуживанию станции."
        ),
    ),
    "Солнечная станция": (
        "Солнечная электростанция на крышах и пустующих землях возле Нарына. Панели и "
        "инверторы закупаем у проверенного поставщика, монтаж делает собственная бригада. "
        "Энергию продаём в сеть и напрямую соседним предприятиям по долгосрочным договорам. "
        "Компания просит у фонда больше половины стоимости проекта, потому что собственных "
        "средств пока не хватает.",
        (
            "Добавить в энергосистему области солнечную генерацию и снизить расходы соседних "
            "предприятий на электроэнергию."
        ),
    ),
    "Швейное производство": (
        "Швейный цех в Оше на шестьдесят машин для пошива рабочей одежды и школьной формы. "
        "Заказы уже есть от двух оптовых компаний и городских школ, часть продукции уходит в "
        "Казахстан и Россию. Деньги фонда пойдут на оборудование для раскроя, автоматические "
        "швейные машины и обучение швей.",
        (
            "Увеличить выпуск, перейти от сезонной работы к круглогодичной и создать рабочие места "
            "для жительниц Ошской области."
        ),
    ),
    "Оптовый склад": (
        "Оптовый склад на въезде в Ош для хранения и распределения продуктов питания по "
        "магазинам юга страны. Склад принимает фуры из Китая и Казахстана, хранит товар и "
        "развозит его небольшими партиями по магазинам. Торговля не входит в приоритетные "
        "отрасли фонда, но проект сокращает путь товара от границы до прилавка.",
        (
            "Снизить затраты небольших магазинов юга на закупку товаров и создать рабочие места на "
            "складе и в доставке."
        ),
    ),
    "Гостевой комплекс": (
        "Гостевой комплекс на сорок номеров в Караколе с кафе, баней и прокатом снаряжения. "
        "Комплекс работает круглый год: летом принимает туристов с Иссык-Куля, зимой лыжников "
        "с горнолыжной базы Каракол. Компания уже держит гостевой дом и турбюро и хорошо знает "
        "местный рынок.",
        (
            "Продлить туристический сезон в Караколе, создать постоянные рабочие места и привлечь "
            "туристов из Казахстана и Азербайджана."
        ),
    ),
    "Развлекательный центр": (
        "Семейный развлекательный центр в Караколе: боулинг, кинозал, детская игровая зона и "
        "кафе. Сейчас вечером в городе почти нечем заняться, и семьи с детьми ездят "
        "развлекаться в Бишкек или Алматы. Центр рассчитан на местных жителей круглый год и на "
        "туристов в сезон.",
        (
            "Дать жителям и туристам Каракола место для семейного отдыха и создать постоянные "
            "рабочие места для молодёжи."
        ),
    ),
    "Интенсивный сад": (
        "Интенсивный яблоневый сад на двадцати гектарах под Токмоком на карликовом подвое. "
        "Деревья на шпалере дают урожай на третий год, капельный полив и противоградовая сетка "
        "защищают урожай. Яблоки сортируем и храним в собственном холодильнике, продаём "
        "торговым сетям и на переработку.",
        (
            "Выращивать яблоки, которые могут заменить импортные, и обучить соседних садоводов "
            "современной технологии."
        ),
    ),
    "Хранилище": (
        "Фруктохранилище с регулируемой атмосферой на тысячу тонн в Токмоке. Садоводы Чуйской "
        "долины смогут сдавать урожай на хранение осенью и продавать его зимой и весной, когда "
        "цены выше. Хранилище стоит рядом с собственным садом компании и загружается в первую "
        "очередь его урожаем.",
        (
            "Сократить потери урожая после сбора, выровнять доходы садоводов в течение года и "
            "создать рабочие места."
        ),
    ),
    "Цех упаковки": (
        "Цех по производству картонной упаковки для фруктов, овощей и молочной продукции в "
        "Таласе. Сейчас производители области покупают коробки в Бишкеке или за границей и "
        "везут их издалека. Линия гофрирования и печати работает на покупном картоне, позже "
        "компания планирует перерабатывать местную макулатуру.",
        (
            "Снизить затраты местных производителей на упаковку и создать постоянные рабочие места "
            "в Таласской области."
        ),
    ),
    "Линия розлива": (
        "Линия розлива питьевой воды и соков в Таласе мощностью три тысячи бутылок в час. "
        "Источник воды находится на участке компании, соки готовятся из концентратов местных "
        "переработчиков. Оборудование выбрано, участок в собственности, нужен только оборотный "
        "капитал на первый сезон.",
        (
            "Выпускать местную питьевую воду и соки для магазинов Таласской и Чуйской областей и "
            "создать рабочие места."
        ),
    ),
}


def _fields(demo: DemoApplication, ids: ReferenceIds, region: str) -> dict[str, Any]:
    description, goals = STORIES[demo.title]
    return {
        "title": demo.title,
        "sector_id": ids.sectors[demo.sector],
        "project_region_id": ids.regions[region],
        "description": description,
        "goals": goals,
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
    for kind, (email, name) in EXPERTS.items():
        if not email_taken(session, email):
            auth.create_staff_user(
                StaffUserCreate.model_validate(
                    {
                        "email": email,
                        "password": password,
                        "full_name": name,
                        "role": "expert",
                        "expertise": kind,
                    }
                )
            )
            report.users += 1
        users[email] = _existing_user(session, email)
    session.commit()
    return users


def _figures(demo: DemoApplication, company: str) -> PlanFigures:
    return PlanFigures(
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


def _upload(
    context: SeedContext, applicant: UserRead, application_id: UUID, files: list[DemoFile]
) -> None:
    checklist = documents.list_items(context.session, applicant, application_id, "ru")
    items = {item.requirement.code: item.id for item in checklist.items}
    for file in files:
        documents.upload_document(
            context.session,
            context.storage,
            applicant,
            application_id,
            documents.NewUpload(
                item_id=items[file.kind], filename=file.filename, content=file.content
            ),
        )


def _attach_documents(
    context: SeedContext,
    demo: DemoApplication,
    applicant: UserRead,
    application_id: UUID,
    company: str,
) -> None:
    figures = _figures(demo, company)
    files = files_for(figures, demo.source, demo.model)
    if demo.outcome in COMMITTEE_OUTCOMES:
        files += committee_files(figures)
    if demo.title in STATEMENTS:
        filename, build = STATEMENTS[demo.title]
        files.append(DemoFile("bank_statements", filename, build(clock.utc_now().date())))
    _upload(context, applicant, application_id, files)


def _move(
    context: SeedContext, demo: DemoApplication, applicant: UserRead, company: DemoCompany
) -> None:
    session, staff, ids = context.session, context.staff, context.ids
    region = company.region
    draft = applications.create_draft(session, applicant)
    context.projects[demo.title] = draft.id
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
    match demo.outcome:
        case "review:1" | "review:2":
            applications.assign(session, analyst, draft.id)
            _stages(session, analyst, draft.id, demo)
            _review_documents(context, demo, (analyst, applicant), draft.id, company.legal_name)
        case "review":
            _stages(session, analyst, draft.id, demo)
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
                        **_proposal(demo),
                    }
                ),
            )
            _opinions(context, analyst, draft.id, demo)
            applications.move_to_stage(session, analyst, draft.id, "appraisal")
            _review_documents(context, demo, (analyst, applicant), draft.id, company.legal_name)
            applications.send_to_committee(session, analyst, draft.id)
            _vote(context, demo, draft.id)
            if demo.outcome != "committee":
                request_report(session, analyst, draft.id, ReportKind.BOARD_PROTOCOL, "ru")
            if demo.outcome == "approved":
                _portfolio_metrics(session, analyst, draft.id, demo.metrics)
    if demo.outcome.startswith("review"):
        _opinions(context, analyst, draft.id, demo)
    applications.spread_stages(session, draft.id)
    _contacts(session, analyst, draft.id, demo)


def _opinions(
    context: SeedContext, analyst: UserRead, application_id: UUID, demo: DemoApplication
) -> None:
    session = context.session
    for item in demo.opinions:
        expert = context.staff[EXPERTS[item.expertise][0]]
        request = applications.request_opinion(
            session,
            analyst,
            application_id,
            applications.OpinionRequest.model_validate(
                {
                    "expertise": item.expertise,
                    "assigned_to_id": expert.id,
                    "due_on": clock.utc_now().date() + timedelta(days=item.due_in_days),
                    "question": item.question,
                }
            ),
        )
        if item.verdict:
            applications.submit_opinion(
                session,
                expert,
                request.id,
                applications.OpinionSubmit.model_validate(
                    {"verdict": item.verdict, "body": item.body}
                ),
            )


def _contacts(
    session: Session, analyst: UserRead, application_id: UUID, demo: DemoApplication
) -> None:
    for item in demo.contacts:
        happened_at = clock.utc_now() - timedelta(days=item.days_ago)
        due = clock.utc_now().date() + timedelta(days=item.due_in_days) if item.next_step else None
        entry = applications.add_contact(
            session,
            analyst,
            application_id,
            applications.ContactFields.model_validate(
                {
                    "kind": item.kind,
                    "happened_at": happened_at,
                    "participants": item.participants,
                    "summary": item.summary,
                    "next_step": item.next_step,
                    "next_step_due": due,
                }
            ),
        )
        if item.done:
            applications.finish_step(session, analyst, entry.id)


RETURN_NOTE = "Нужны подписанные договоры с поставщиками оборудования."


def _stages(
    session: Session, analyst: UserRead, application_id: UUID, demo: DemoApplication
) -> None:
    if demo.returned_from:
        applications.move_to_stage(session, analyst, application_id, demo.returned_from)
        current = applications.get_accessible_application(session, analyst, application_id)
        applications.go_back(
            session,
            analyst,
            application_id,
            applications.StageAction(version=current.version, note=RETURN_NOTE),
        )
    if demo.stage:
        applications.move_to_stage(session, analyst, application_id, demo.stage)
    if demo.overdue_days:
        stage = applications.current_stage(session, application_id)
        if stage is not None:
            days_left = (stage.due_at - clock.utc_now()).days + 1
            shift = timedelta(days=days_left + demo.overdue_days)
            stage.started_at -= shift
            stage.due_at -= shift
            session.commit()


COMMITTEE_OUTCOMES = frozenset({"committee", "approved", "rejected"})
MODEL_NOTE = "В модели нет расчёта выручки на 2029 год, добавьте его."


def _review_documents(
    context: SeedContext,
    demo: DemoApplication,
    people: tuple[UserRead, UserRead],
    application_id: UUID,
    company: str,
) -> None:
    session = context.session
    analyst, applicant = people
    checklist = documents.list_items(session, analyst, application_id, "ru")
    received = {item.requirement.code: item for item in checklist.items if item.versions}
    returned = "financial_model" if demo.outcome == "review:2" else None
    for code, item in received.items():
        if code != returned:
            documents.accept_item(
                session, analyst, item.id, documents.AcceptRequest(document_id=item.versions[0].id)
            )
    if returned is None or returned not in received:
        return
    results = documents.return_items(
        session,
        analyst,
        application_id,
        documents.ReturnRequest(
            items=[documents.ReturnedItem(id=received[returned].id, note=MODEL_NOTE)]
        ),
    )
    model = next(
        file
        for file in files_for(_figures(demo, company), demo.source, demo.model)
        if file.kind == returned
    )
    _upload(context, applicant, application_id, [model])
    request_id = results[0].info_request_id
    if request_id is not None:
        applications.respond_to_info_request(
            session,
            applicant,
            application_id,
            request_id,
            applications.InfoRequestRespond(
                response_message="Добавили расчёт на 2029 год, новая версия модели загружена."
            ),
        )


def _proposal(demo: DemoApplication) -> dict[str, object]:
    total = demo.requested + demo.own
    amount = min(demo.requested, total * MAX_SHARE_PERCENT // 100)
    return {
        "proposed_amount": amount,
        "proposed_share_percent": round(amount / total * 100, 2),
        "proposed_rationale": RATIONALE,
    }


def _vote(context: SeedContext, demo: DemoApplication, application_id: UUID) -> None:
    for (email, _, _), vote in zip(BOARD, demo.votes, strict=False):
        if vote is None:
            continue
        choice, reason, comment = vote
        applications.cast_vote(
            context.session,
            context.staff[email],
            application_id,
            applications.VoteCreate.model_validate(
                {"choice": choice, "reason_code": reason, "comment": comment}
            ),
        )


def _demo_profile(session: Session, admin: UserRead) -> None:
    profile = read_profile(session)
    if profile.config.holidays:
        return
    config = profile.config.model_copy(
        update={
            "holidays": list(KYRGYZ_HOLIDAYS_2027),
            "voting": VotingConfig(quorum=DEMO_QUORUM),
        }
    )
    save_profile(
        session,
        FundProfileWrite(
            version=profile.version,
            name=profile.name,
            config=config,
            rules_text=profile.rules_text,
        ),
        admin.id,
    )
    session.commit()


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
    update_organization(
        session,
        organization.id,
        OrganizationUpdate.model_validate(
            {
                "founders": [
                    {"full_name": name, "share_percent": share, "is_beneficiary": final}
                    for name, share, final in OWNERS[company.email]
                ],
                "managers": [{"full_name": company.director, "position": "Директор"}],
                "accounts": [
                    {"bank": "Демо Банк", "currency": "KGS", "last_digits": company.inn[-4:]}
                ],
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


UNANSWERED_QUESTIONS = (
    "Можно ли участвовать двум компаниям в одном проекте?",
    "Принимает ли фонд оборудование в залог?",
)
GUEST_QUESTION = "Может ли компания из Казахстана участвовать в проекте как партнёр?"
OPEN_QUESTION = "Можно ли заменить поставщика оборудования после подачи заявки?"
ANSWERED_QUESTION = "Нужно ли заверять бизнес-план у нотариуса?"
ANSWER = "Нет, заверять не нужно. Достаточно файла PDF с печатью компании."


def _questions(session: Session, analyst: UserRead) -> None:
    def question(text: str) -> assistant.QuestionWrite:
        return assistant.QuestionWrite(question=text, locale=UserLocale.RU)

    applicant = _existing_user(session, "agro@example.test")
    answered = assistant.ask_as_user(session, applicant, question(ANSWERED_QUESTION))
    assistant.answer_question(session, analyst, answered.id, assistant.AnswerWrite(answer=ANSWER))
    assistant.ask_as_user(
        session, _existing_user(session, "textile@example.test"), question(OPEN_QUESTION)
    )
    assistant.ask_as_guest(session, question(GUEST_QUESTION))


def _knowledge(session: Session, admin: UserRead) -> None:
    for article in demo_articles(clock.utc_now().date()):
        assistant.create_article(session, admin, article)
    for question in UNANSWERED_QUESTIONS:
        assistant.log_dialog(session, question, "ru", assistant.Outcome.NO_ANSWER)


MEETING_PLACE = "Малый зал, второй этаж"
HELD_MEETING = ("Интенсивный сад", "Цех упаковки")
NEXT_MEETING = ("Гостевой комплекс", "Оптовый склад")
DISSENT = (
    "Голосую за проект, но прошу отметить: договор на поливную воду подписан только на один сезон."
)


def _meetings(context: SeedContext) -> None:
    session = context.session
    analyst = context.staff["analyst1@example.test"]
    member = context.staff[BOARD[1][0]]
    ids = context.projects
    applications.add_dissent(
        session,
        member,
        ids[HELD_MEETING[0]],
        1,
        applications.DissentCreate(text=DISSENT),
    )
    applications.record_held_meeting(
        session, analyst.id, [ids[title] for title in HELD_MEETING], MEETING_PLACE
    )
    config = read_profile(session).config
    day = add_working_days(clock.utc_now(), 5, config.holidays, config.utc_offset_hours)
    applications.plan_meeting(
        session,
        analyst,
        applications.MeetingWrite.model_validate(
            {
                "held_at": day.replace(hour=4, minute=0, second=0, microsecond=0),
                "place": MEETING_PLACE,
                "items": [{"application_id": ids[title]} for title in NEXT_MEETING],
            }
        ),
    )


def _signers(context: SeedContext) -> list[UserRead]:
    emails = ("analyst1@example.test", EXPERTS["legal"][0], BOARD[0][0])
    return [context.staff[email] for email in emails]


def _contracts(context: SeedContext) -> None:
    people = _signers(context)
    for title, story in zip(HELD_MEETING, (signed_story, waiting_story), strict=True):
        project = portfolio.create_project(context.session, context.projects[title])
        if project is not None:
            story(context.session, context.storage, project.id, people)


def _walk_in(context: SeedContext) -> None:
    session, demo = context.session, WALK_IN
    analyst = context.staff["analyst1@example.test"]
    company = {**WALK_IN_COMPANY, "region_id": context.ids.regions["naryn"]}
    draft = applications.create_walk_in(
        session, analyst, applications.WalkInCreate.model_validate({"organization": company})
    )
    changes = {"version": draft.version, **_fields(demo, context.ids, "naryn")}
    applications.update_draft(
        session, analyst, draft.id, applications.ApplicationUpdate.model_validate(changes)
    )
    name = str(WALK_IN_COMPANY["legal_name"])
    consent = DemoFile("paper_consent", "soglasie-skan.pdf", build_scan_pdf(1))
    files = [*files_for(_figures(demo, name), demo.source, demo.model), consent]
    _upload(context, analyst, draft.id, files)
    submitted = applications.submit(session, analyst, draft.id, consent_accepted=False)
    applications.run_prescreening(session, submitted.id)
    applications.assign(session, analyst, draft.id)
    context.report.companies += 1
    context.report.applications += 1


def _scene(context: SeedContext, title: str, email: str) -> Scene | None:
    project = portfolio.create_project(context.session, context.projects[title])
    if project is None:
        return None
    people = People(
        applicant=_existing_user(context.session, email),
        analyst=context.staff["analyst1@example.test"],
        member=context.staff[BOARD[0][0]],
    )
    return Scene(context.session, context.storage, people, project.id)


def _history(context: SeedContext) -> None:
    companies = {company.email: company for company in COMPANIES}
    for email, demo, days in HISTORY:
        applicant = _existing_user(context.session, email)
        _move(context, demo, applicant, companies[email])
        context.report.applications += 1
        application_id = context.projects[demo.title]
        read_notifications(context.session, application_id)
        move_back(context.session, application_id, timedelta(days=days))


def _projects(context: SeedContext) -> None:
    monitored = _scene(context, MONITORED, "textile@example.test")
    if monitored is not None:
        old_story(
            context.session,
            context.storage,
            monitored.project_id,
            _signers(context),
            MONITORED_DAYS - 7,
        )
        monitored_story(monitored, context.projects[MONITORED])
    finished = _scene(context, FINISHED, "tour@example.test")
    if finished is not None:
        old_story(
            context.session,
            context.storage,
            finished.project_id,
            _signers(context),
            FINISHED_DAYS - 7,
        )
        finished_story(finished, context.projects[FINISHED])
    planned = _scene(context, HELD_MEETING[0], "garden@example.test")
    if planned is not None:
        planned_story(planned)


def _office(context: SeedContext) -> None:
    offset = read_profile(context.session).config.utc_offset_hours
    staff = context.staff
    office = Office(
        session=context.session,
        analyst=staff["analyst1@example.test"],
        colleague=staff["analyst2@example.test"],
        admin=staff["admin@example.test"],
        member=staff[BOARD[0][0]],
        absent=staff[BOARD[3][0]],
        deputy=staff[BOARD[4][0]],
        today=local_date(clock.utc_now(), offset),
        utc_offset_hours=offset,
    )
    office_story(office, context.projects[NEXT_MEETING[0]])


def _partners(context: SeedContext) -> None:
    offset = read_profile(context.session).config.utc_offset_hours
    partner_story(
        context.session,
        context.staff["admin@example.test"],
        context.ids.regions,
        local_date(clock.utc_now(), offset),
    )


def seed(session: Session, auth: AuthService, password: str, storage: FileStorage) -> SeedReport:
    report = SeedReport()
    staff = _staff(session, auth, password, report)
    _demo_profile(session, staff["admin@example.test"])
    context = SeedContext(session, storage, password, staff, reference_ids(session), report)
    for company in COMPANIES:
        _company(context, company)
    if report.companies:
        _questions(session, staff["analyst1@example.test"])
        _knowledge(session, staff["admin@example.test"])
        _meetings(context)
        _contracts(context)
        _history(context)
        _projects(context)
        _walk_in(context)
        _office(context)
        _partners(context)
    return report
