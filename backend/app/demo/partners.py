from datetime import date, timedelta
from uuid import UUID

from sqlalchemy.orm import Session

from app.modules.partners.public import (
    PartnerAction,
    PartnerDecision,
    PartnerKind,
    PartnerWrite,
    apply,
    decide,
)
from app.modules.users.public import UserLocale, UserRead

TERM = timedelta(days=365)
RU, KY, EN = UserLocale.RU, UserLocale.KY, UserLocale.EN
ACCREDIT, SUSPEND = PartnerAction.ACCREDIT, PartnerAction.SUSPEND

DemoPartner = tuple[str, PartnerKind, str, list[UserLocale], str, tuple[PartnerAction, ...]]
PARTNERS: tuple[DemoPartner, ...] = (
    (
        "Демо Консалт Бишкек",
        PartnerKind.CONSULTANT,
        "bishkek",
        [RU, KY, EN],
        "Помогаем написать бизнес-план и собрать финансовую модель для производственных проектов.",
        (ACCREDIT,),
    ),
    (
        "Демо Оценка Юг",
        PartnerKind.APPRAISER,
        "osh_city",
        [RU, KY],
        "Оцениваем здания, землю и оборудование в Оше и соседних областях.",
        (ACCREDIT,),
    ),
    (
        "Демо Аудит",
        PartnerKind.AUDITOR,
        "bishkek",
        [RU, EN],
        "Проверяем финансовую отчётность малых и средних компаний.",
        (ACCREDIT,),
    ),
    (
        "Демо Проект Нарын",
        PartnerKind.ENGINEER,
        "naryn",
        [RU, KY],
        "Готовим технические проекты малых электростанций и сметы строительства.",
        (),
    ),
    (
        "Демо Право",
        PartnerKind.LAWYER,
        "chui",
        [RU],
        "Готовим учредительные документы и договоры для совместных предприятий.",
        (ACCREDIT, SUSPEND),
    ),
)
REASONS = {
    ACCREDIT: "Документы проверены, есть опыт работы больше трёх лет.",
    SUSPEND: "Не прислали подтверждение лицензии в срок.",
}


def partner_story(session: Session, admin: UserRead, regions: dict[str, UUID], today: date) -> None:
    for number, (name, kind, region, languages, about, actions) in enumerate(PARTNERS, start=1):
        partner = apply(
            session,
            PartnerWrite(
                name=name,
                kind=kind,
                region_id=regions[region],
                languages=languages,
                about=about,
                contact=f"partner{number}@example.test",
            ),
        )
        for action in actions:
            until = today + TERM if action == ACCREDIT else None
            decide(
                session,
                admin,
                partner.id,
                PartnerDecision(action=action, until=until, reason=REASONS[action]),
            )
