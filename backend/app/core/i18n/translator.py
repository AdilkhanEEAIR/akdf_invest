import json
from functools import cache
from pathlib import Path
from typing import Literal, cast, get_args

Locale = Literal["ru", "ky", "en"]

DEFAULT_LOCALE: Locale = "ru"
SUPPORTED_LOCALES: tuple[Locale, ...] = get_args(Locale)

_MESSAGES_DIR = Path(__file__).parent


@cache
def load_messages(locale: Locale) -> dict[str, str]:
    raw = json.loads((_MESSAGES_DIR / f"{locale}.json").read_text(encoding="utf-8"))
    return cast("dict[str, str]", raw)


def negotiate_locale(accept_language: str | None) -> Locale:
    if not accept_language:
        return DEFAULT_LOCALE

    weighted: list[tuple[float, int, str]] = []
    for position, part in enumerate(accept_language.split(",")):
        tag, _, quality = part.strip().partition(";q=")
        try:
            weight = float(quality) if quality else 1.0
        except ValueError:
            continue
        weighted.append((-weight, position, tag.split("-")[0].lower()))

    for _, _, language in sorted(weighted):
        for locale in SUPPORTED_LOCALES:
            if language == locale:
                return locale
    return DEFAULT_LOCALE


def has_message(key: str) -> bool:
    return key in load_messages(DEFAULT_LOCALE)


def translate(key: str, locale: Locale, params: dict[str, str | int | float] | None = None) -> str:
    template = load_messages(locale).get(key) or load_messages(DEFAULT_LOCALE).get(key, key)
    return template.format(**params) if params else template
