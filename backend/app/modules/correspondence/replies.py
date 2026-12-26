from datetime import date
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import AppError
from app.modules.applications.public import ApplicationFacts, ApplicationStatus, visible_facts
from app.modules.correspondence.models import Letter, LetterDirection
from app.modules.correspondence.reading import LetterRead, visible_letter
from app.modules.correspondence.register import LetterCreate, create_letter, invalid
from app.modules.documents.public import awaited_documents
from app.modules.reports.public import letter_document
from app.modules.users.public import UserRead

GREETING = "Здравствуйте!"
CLOSING = "С уважением,\nАзербайджано-Кыргызский фонд развития"
SUBJECT_MAX = 300
DATE = "%d.%m.%Y"
STATUS_TEXTS = {
    ApplicationStatus.DRAFT: "заявка заполняется и ещё не подана.",
    ApplicationStatus.SUBMITTED: "заявка подана, идёт проверка по правилам фонда.",
    ApplicationStatus.PRESCREENING: "заявка подана, идёт проверка по правилам фонда.",
    ApplicationStatus.IN_REVIEW: "заявку изучает аналитик фонда.",
    ApplicationStatus.INFO_REQUESTED: (
        "фонд запросил уточнения. Вопрос ждёт ответа в вашем личном кабинете."
    ),
    ApplicationStatus.COMMITTEE: "заявка передана правлению фонда, решение ещё не принято.",
    ApplicationStatus.APPROVED: "заявка одобрена. Решение и условия есть в вашем личном кабинете.",
    ApplicationStatus.REJECTED: "заявка отклонена. Решение и причины есть в вашем личном кабинете.",
    ApplicationStatus.WITHDRAWN: "заявка отозвана.",
}


class ReplyTemplate(StrEnum):
    RECEIVED = "received"
    DOCUMENTS = "documents"
    STATUS = "status"
    BLANK = "blank"


class ReplyCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    template: ReplyTemplate


def _day(value: date | None) -> str:
    return value.strftime(DATE) if value else ""


def _received(letter: Letter) -> str:
    theirs = f" № {letter.their_number}" if letter.their_number else ""
    dated = f" от {_day(letter.their_date)}" if letter.their_date else ""
    return (
        f"Ваше письмо{theirs}{dated} получено и зарегистрировано "
        f"{_day(letter.registered_on)} под номером {letter.number}."
    )


def _named(facts: ApplicationFacts) -> str:
    number = f" {facts.number}" if facts.number else ""
    title = f" «{facts.title}»" if facts.title else ""
    return f"{number}{title}"


def _main_text(session: Session, facts: ApplicationFacts | None, template: ReplyTemplate) -> str:
    if template in {ReplyTemplate.RECEIVED, ReplyTemplate.BLANK}:
        return "" if template == ReplyTemplate.BLANK else "Мы изучим его и ответим по существу."
    if facts is None:
        raise invalid("template", "no_application")
    if template == ReplyTemplate.STATUS:
        return f"Состояние заявки{_named(facts)}: {STATUS_TEXTS[facts.status]}"
    names = awaited_documents(session, facts.id)
    if not names:
        raise invalid("template", "nothing_missing")
    lines = "\n".join(f"{index}. {name}" for index, name in enumerate(names, start=1))
    return (
        f"Чтобы продолжить работу по заявке{_named(facts)}, нам нужны документы:\n{lines}\n\n"
        "Загрузите их в личном кабинете, в разделе документов заявки."
    )


def reply_to_letter(
    session: Session, user: UserRead, letter_id: UUID, data: ReplyCreate
) -> LetterRead:
    letter = visible_letter(session, user, letter_id)
    if letter.direction != LetterDirection.INCOMING:
        raise invalid("template", "not_incoming")
    facts = visible_facts(session, user, letter.application_id) if letter.application_id else None
    main = _main_text(session, facts, data.template)
    parts = (GREETING, _received(letter) if main else "", main, CLOSING)
    draft = LetterCreate(
        direction=LetterDirection.OUTGOING,
        counterparty=letter.counterparty,
        subject=f"Ответ на письмо: {letter.subject}"[:SUBJECT_MAX],
        body="\n\n".join(part for part in parts if part),
        application_id=facts.id if facts else None,
        reply_to_id=letter.id,
    )
    return create_letter(session, user, draft)


def letter_word(session: Session, user: UserRead, letter_id: UUID, settings: Settings) -> bytes:
    letter = visible_letter(session, user, letter_id)
    if letter.direction != LetterDirection.OUTGOING or not letter.body:
        raise AppError("resource.not_found", 404)
    return letter_document(
        session,
        settings.templates_dir,
        {
            "number": letter.number or "без номера",
            "date": _day(letter.registered_on) or "не отправлено",
            "counterparty": letter.counterparty,
            "subject": letter.subject,
            "body": letter.body,
        },
    )
