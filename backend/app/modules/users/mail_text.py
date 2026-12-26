from email.message import EmailMessage
from html import escape

from app.core.i18n.translator import Locale, translate
from app.modules.users.models import OutboxMessage, UserLocale

PAGE = """<!doctype html>
<html lang="{locale}">
<body style="margin:0;padding:24px;background:#f5f3f1;font-family:Arial,sans-serif;color:#241c1e">
<table role="presentation" align="center" cellpadding="0" cellspacing="0" width="100%"
 style="max-width:560px;background:#ffffff;border-radius:12px">
<tr><td style="padding:32px">
<p style="margin:0 0 20px;font-weight:bold;color:#7a1f33">AKDF Invest</p>
<h1 style="margin:0 0 12px;font-size:20px;line-height:1.35">{subject}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.6">{text}</p>
<p style="margin:0 0 24px"><a href="{link}"
 style="display:inline-block;padding:12px 20px;border-radius:8px;background:#7a1f33;
color:#ffffff;text-decoration:none">{action}</a></p>
<p style="margin:0;font-size:12px;line-height:1.5;color:#6b5f62">{footer}</p>
</td></tr></table>
</body>
</html>
"""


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
    page = PAGE.format(
        locale=locale,
        subject=escape(text(f"{message.template}.subject")),
        text=escape(text(f"{message.template}.text")),
        link=escape(link, quote=True),
        action=escape(text(f"{message.template}.action")),
        footer=escape(text("footer")),
    )
    email.add_alternative(page, subtype="html")
    return email
