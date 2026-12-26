import pytest

from app.core import clock
from app.core.i18n.translator import load_messages
from app.modules.users.mail_text import build_email
from app.modules.users.models import MailTemplate, OutboxMessage

PARTS = ("subject", "text", "action")


@pytest.mark.parametrize("locale", ["ru", "ky", "en"])
@pytest.mark.parametrize("template", list(MailTemplate))
def test_every_letter_is_written_in_every_language(template: MailTemplate, locale: str) -> None:
    message = OutboxMessage(
        address="owner@example.test",
        template=template,
        locale=locale,
        data={"path": f"/{locale}/applicant?a=1&b=2", "number": "APP-7"},
        created_at=clock.utc_now(),
    )

    email = build_email(message, "Fund <no-reply@example.test>", "http://localhost:3000/")
    plain = email.get_body(preferencelist=("plain",))
    page = email.get_body(preferencelist=("html",))

    assert plain is not None
    assert page is not None
    assert f"http://localhost:3000/{locale}/applicant?a=1&b=2" in plain.get_content()
    assert 'href="http://localhost:3000/' in page.get_content()
    assert "a=1&amp;b=2" in page.get_content()
    assert "mail." not in email["Subject"]
    if template != MailTemplate.RESET_LINK:
        assert "APP-7" in email["Subject"]


def test_the_languages_have_their_own_texts() -> None:
    for template in MailTemplate:
        for part in PARTS:
            key = f"mail.{template}.{part}"
            texts = {load_messages("ru")[key], load_messages("ky")[key], load_messages("en")[key]}
            assert len(texts) == 3
