import smtplib
from collections.abc import Iterator
from datetime import timedelta
from email import message_from_bytes, policy
from email.message import EmailMessage

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.jobs.models import Job
from app.modules.applications.models import InfoRequest
from app.modules.applications.public import check_deadlines
from app.modules.users import mail_jobs
from app.modules.users.mail import Letter, configure_mail, queue_mail
from app.modules.users.mail_jobs import send_message
from app.modules.users.models import MailStatus, MailTemplate, OutboxMessage, User
from tests.api.application_helpers import submitted
from tests.api.auth_helpers import CLIENT, register
from tests.api.conftest import StaffLogin
from tests.api.test_review_api import url

FORGOT = "/api/v1/auth/password/forgot"
OWNER = "owner@example.test"
MESSAGE = "Пришлите договор аренды на 500 000 долларов"


@pytest.fixture
def in_review(applicant: TestClient, db_session: Session) -> str:
    return submitted(applicant, db_session)


@pytest.fixture
def mail_on(app: FastAPI) -> Iterator[None]:
    assert app.state.settings.mail_mode == "off"
    configure_mail("file")
    yield
    configure_mail("off")


def outbox(session: Session) -> list[OutboxMessage]:
    session.expire_all()
    return list(session.scalars(select(OutboxMessage).order_by(OutboxMessage.created_at)))


def ask(analyst: TestClient, application_id: str, days: int = 10) -> None:
    due = clock.utc_now() + timedelta(days=days)
    created = analyst.post(
        url(application_id, "/info-requests"),
        json={"message": MESSAGE, "due_at": due.isoformat()},
        headers=CLIENT,
    )
    assert created.status_code == 201, created.text


def read_files(settings: Settings) -> list[EmailMessage]:
    return [
        message_from_bytes(path.read_bytes(), policy=policy.default)
        for path in sorted(settings.mail_dir.glob("*.eml"))
    ]


def test_mail_is_only_recorded_by_default(
    analyst: TestClient, in_review: str, db_session: Session
) -> None:
    ask(analyst, in_review)

    message = outbox(db_session)[0]
    assert (message.status, message.data, message.template) == ("off", None, "info_request")
    assert db_session.scalars(select(Job).where(Job.kind == "mail.send")).all() == []


@pytest.mark.usefixtures("mail_on")
def test_a_letter_says_little_and_forgets_its_data(
    analyst: TestClient, in_review: str, db_session: Session, settings: Settings
) -> None:
    ask(analyst, in_review)
    queued = outbox(db_session)[0]
    send_message(db_session, settings.model_copy(update={"mail_mode": "file"}), queued)

    letter = read_files(settings)[0]
    body = letter.get_body(preferencelist=("plain",))
    assert body is not None
    text = body.get_content()
    assert letter["To"] == OWNER
    assert "APP-000001" in letter["Subject"]
    assert f"http://localhost:3000/ru/applicant/applications/{in_review}" in text
    assert "500" not in text
    assert (queued.status, queued.data, queued.attempts) == ("sent", None, 1)


@pytest.mark.usefixtures("mail_on")
def test_a_broken_server_is_retried_and_then_given_up(
    db_session: Session,
    client: TestClient,
    settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register(client)
    owner = db_session.scalars(select(User)).one()
    message = queue_mail(db_session, owner.id, Letter(MailTemplate.DECISION, "/applicant", "A-1"))
    assert message is not None

    def refuse(*_: object) -> None:
        raise smtplib.SMTPServerDisconnected(OWNER)

    monkeypatch.setattr(mail_jobs, "_to_server", refuse)
    live = settings.model_copy(update={"mail_mode": "smtp"})
    states: list[tuple[str, int]] = []
    for _ in range(6):
        send_message(db_session, live, message)
        states.append((message.status, message.attempts))
    jobs = db_session.scalars(select(Job).order_by(Job.run_after)).all()
    waits = [round((job.run_after - clock.utc_now()).total_seconds() / 60) for job in jobs]

    assert states[3] == ("queued", 4)
    assert states[4:] == [("failed", 5), ("failed", 5)]
    assert waits == [0, 1, 5, 30, 120]
    assert (message.error, message.data) == ("SMTPServerDisconnected", None)


@pytest.mark.usefixtures("mail_on")
def test_the_applicant_chooses_the_letters_but_not_the_reset(
    analyst: TestClient,
    applicant: TestClient,
    in_review: str,
    db_session: Session,
) -> None:
    muted = applicant.patch(
        "/api/v1/users/me", json={"muted_emails": ["info_request"]}, headers=CLIENT
    )
    refused = applicant.patch(
        "/api/v1/users/me", json={"muted_emails": ["password_reset"]}, headers=CLIENT
    )
    ask(analyst, in_review)
    applicant.post(FORGOT, json={"email": OWNER}, headers=CLIENT)

    messages = outbox(db_session)
    assert muted.json()["muted_emails"] == ["info_request"]
    assert refused.status_code == 422
    assert [message.template for message in messages] == ["password_reset"]
    assert messages[0].data is not None
    assert messages[0].data["path"].startswith("/ru/password/reset?token=")


def test_the_reminder_comes_once_three_days_before(
    analyst: TestClient, in_review: str, db_session: Session
) -> None:
    ask(analyst, in_review)
    due = db_session.scalars(select(InfoRequest.due_at)).one()
    assert due is not None

    early = check_deadlines(db_session, due - timedelta(days=4))["reminded"]
    first = check_deadlines(db_session, due - timedelta(days=2))["reminded"]
    second = check_deadlines(db_session, due - timedelta(days=1))["reminded"]

    assert (early, first, second) == (0, 1, 0)
    assert [message.template for message in outbox(db_session)] == [
        "info_request",
        "deadline_reminder",
    ]


def test_the_admin_reads_the_log_without_addresses(
    analyst: TestClient, in_review: str, staff_login: StaffLogin
) -> None:
    ask(analyst, in_review)
    admin = staff_login("admin", "admin@example.test")

    page = admin.get("/api/v1/admin/mail", params={"status": MailStatus.OFF}).json()

    assert (page["mode"], page["total"]) == ("off", 1)
    assert page["items"][0]["address"] == "o***@example.test"
    assert "data" not in page["items"][0]
    assert admin.get("/api/v1/admin/mail", params={"status": "sent"}).json()["total"] == 0
    assert analyst.get("/api/v1/admin/mail").status_code == 403
