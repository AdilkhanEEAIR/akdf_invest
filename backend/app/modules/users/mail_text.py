from email.message import EmailMessage

from app.core.i18n.translator import Locale, translate
from app.modules.users.models import OutboxMessage, UserLocale


def _locale(message: OutboxMessage) -> Locale:
    locales: dict[str, Locale] = {UserLocale.RU: "ru", UserLocale.KY: "ky", UserLocale.EN: "en"}
    return locales[message.locale]


def build_email(message: OutboxMessage, sender: str, site: str) -> EmailMessage:
    locale = _locale(message)
    data = message.data or {}
    number = str(data.get("number") or "")
    link = f"{site.rstrip('/')}{data.get('path', '/')}"

    def text(key: str) -> str:
        return translate(f"mail.{key}", locale, {"number": number})

    body = [text(f"{message.template}.text"), link, text("footer")]
    email = EmailMessage()
    email["Subject"] = text(f"{message.template}.subject")
    email["From"] = sender
    email["To"] = message.address
    email["Date"] = message.created_at
    email.set_content("\n\n".join(body))
    return email
