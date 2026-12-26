from dataclasses import dataclass
from datetime import date, timedelta
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core import clock
from app.core.db import Base
from app.demo.timeline import stamp
from app.modules.assignments import public as assignments
from app.modules.correspondence import public as letters
from app.modules.integrations import public as integrations
from app.modules.users import public as users


@dataclass(frozen=True)
class Office:
    session: Session
    analyst: users.UserRead
    colleague: users.UserRead
    admin: users.UserRead
    member: users.UserRead
    absent: users.UserRead
    deputy: users.UserRead
    today: date
    utc_offset_hours: int


def _incoming(office: Office, days_ago: int, **fields: object) -> UUID:
    data = letters.LetterCreate.model_validate({"direction": "incoming", **fields})
    letter_id = letters.create_letter(office.session, office.analyst, data).id
    _date(office, letter_id, days_ago)
    return letter_id


def _date(office: Office, letter_id: UUID, days_ago: int) -> None:
    first = office.today.replace(month=1, day=1)
    stamp(
        office.session,
        "letters",
        letter_id,
        registered_on=max(office.today - timedelta(days=days_ago), first),
        created_at=clock.utc_now() - timedelta(days=days_ago),
    )


def _resolve(office: Office, letter_id: UUID, text: str, *people: users.UserRead) -> list[UUID]:
    data = letters.ResolutionCreate(
        text=text,
        due_on=office.today + timedelta(days=5),
        executor_ids=[person.id for person in people],
    )
    made = letters.resolve(office.session, office.member, letter_id, data)
    return [executor.assignment_id for executor in made.resolutions[0].executors]


def _answered(office: Office) -> None:
    source = _incoming(
        office,
        20,
        counterparty="Ассоциация переработчиков «Дан»",
        subject="О порядке подачи заявок в фонд",
        body="Просят объяснить, какие документы нужны и сколько длится рассмотрение.",
        their_number="41-07",
    )
    work = _resolve(office, source, "Подготовить ответ с перечнем документов", office.colleague)[0]
    report = assignments.AssignmentFinish(report="Ответ готов, перечень взят из условий фонда.")
    assignments.finish(office.session, office.colleague, work, report)
    assignments.accept(office.session, office.member, work)
    now = clock.utc_now()
    stamp(
        office.session,
        "assignments",
        work,
        created_at=now - timedelta(days=19),
        due_on=office.today - timedelta(days=12),
        done_at=now - timedelta(days=14),
    )
    reply = letters.reply_to_letter(
        office.session,
        office.analyst,
        source,
        letters.ReplyCreate.model_validate({"template": "received"}),
    )
    chain = letters.LetterSend(approver_ids=[office.member.id])
    letters.send_letter(office.session, office.analyst, reply.id, chain)
    agreed = letters.LetterDecide.model_validate({"decision": "approved"})
    letters.decide_letter(office.session, office.member, reply.id, agreed)
    letters.mark_sent(office.session, office.analyst, reply.id)
    _date(office, reply.id, 13)


def _late(office: Office) -> None:
    source = _incoming(
        office,
        12,
        counterparty="ОсОО «Вода и сады»",
        subject="О встрече по проектам орошения",
        body="Предлагают встретиться и показать оборудование для капельного полива.",
    )
    works = _resolve(
        office, source, "Согласовать дату встречи и список участников", office.colleague
    )
    for work in works:
        stamp(
            office.session,
            "assignments",
            work,
            created_at=clock.utc_now() - timedelta(days=11),
            due_on=office.today - timedelta(days=2),
        )


def _fresh(office: Office, application_id: UUID) -> None:
    filed = _incoming(
        office,
        5,
        counterparty="Типография «Бет»",
        subject="Рекламное предложение",
        body="Предлагают печать буклетов.",
    )
    note = letters.LetterFileAway(note="Реклама, ответ не нужен.")
    letters.file_away(office.session, office.analyst, filed, note)
    _incoming(
        office,
        1,
        counterparty="ОсОО «Иссык-Куль Тур»",
        subject="О ходе рассмотрения заявки",
        body="Просят сообщить, на каком этапе заявка и нужны ли ещё документы.",
        their_number="12/26",
        application_id=application_id,
    )
    draft = letters.create_letter(
        office.session,
        office.analyst,
        letters.LetterCreate.model_validate(
            {
                "direction": "outgoing",
                "counterparty": "Областное управление развития",
                "subject": "О приглашении на день открытых дверей",
                "body": "Здравствуйте!\n\nПриглашаем вас на день открытых дверей фонда. "
                "Расскажем, какие проекты фонд поддерживает и как подать заявку.\n\n"
                "С уважением,\nАзербайджано-Кыргызский фонд развития",
            }
        ),
    )
    chain = letters.LetterSend(approver_ids=[office.member.id, office.admin.id])
    letters.send_letter(office.session, office.analyst, draft.id, chain)


def _tasks(office: Office, application_id: UUID) -> None:
    def ask(author: users.UserRead, doer: users.UserRead, text: str, days: int) -> UUID:
        data = assignments.AssignmentCreate(
            assignee_id=doer.id,
            text=text,
            due_on=office.today + timedelta(days=days),
            application_id=application_id,
        )
        return assignments.create(office.session, author, data).id

    ask(office.member, office.analyst, "Уточнить у компании, кто будет управлять комплексом", 4)
    done = ask(office.analyst, office.colleague, "Сверить смету проекта с ценами подрядчиков", 2)
    report = assignments.AssignmentFinish(
        report="Сверено по трём предложениям: смета выше средней цены на 4 %."
    )
    assignments.finish(office.session, office.colleague, done, report)


def _read_old_notices(session: Session) -> None:
    table = Base.metadata.tables["notifications"]
    waiting = session.scalars(
        select(Base.metadata.tables["letters"].c.id).where(
            Base.metadata.tables["letters"].c.status.in_(("registered", "on_approval"))
        )
    )
    live = {str(letter_id) for letter_id in waiting}
    rows = session.execute(
        select(table.c.id, table.c.params).where(table.c.type.startswith("letter."))
    ).all()
    old = [row.id for row in rows if row.params.get("letter_id") not in live]
    session.execute(update(table).where(table.c.id.in_(old)).values(is_read=True))
    session.commit()


def office_story(office: Office, application_id: UUID) -> None:
    _answered(office)
    _late(office)
    _fresh(office, application_id)
    _tasks(office, application_id)
    integrations.request_check(
        office.session,
        office.analyst,
        application_id,
        integrations.ExternalSystem.COMPANY_REGISTRY,
    )
    _read_old_notices(office.session)
    users.create_substitution(
        office.session,
        office.absent,
        office.absent.id,
        users.SubstitutionCreate(
            substitute_id=office.deputy.id,
            starts_on=office.today,
            ends_on=office.today + timedelta(days=9),
        ),
        office.utc_offset_hours,
    )
