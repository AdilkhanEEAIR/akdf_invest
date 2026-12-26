import re

EMAIL = re.compile(r"[^\s@<>()\[\]{},;:\"'«»]+@[^\s@<>()\[\]{},;:\"'«»]+\.[^\W\d_]{2,}")
NUMBER = re.compile(r"(?<![\w.,])\+?\(?\d(?:[\s\u00a0().\-–]{0,3}\d)+(?!\w)")
SUM = re.compile(r"\d{1,3}(?:[ \u00a0.]\d{3})+")
PHONE = re.compile(r"(?:\+?996|0)\d{9}|\+\d{9,15}")
DATE = re.compile(r"\d{1,2}[.\-]\d{1,2}[.\-]\d{4}|\d{4}-\d{2}-\d{2}")
LONG_NUMBER_DIGITS = 10


def _mask_number(match: re.Match[str]) -> str:
    text = match.group()
    digits = re.sub(r"[^\d+]", "", text)
    if DATE.fullmatch(text):
        return text
    if PHONE.fullmatch(digits):
        return "[телефон]"
    if SUM.fullmatch(text) or len(digits) < LONG_NUMBER_DIGITS:
        return text
    return "[номер]"


def hide_personal(text: str) -> str:
    return NUMBER.sub(_mask_number, EMAIL.sub("[почта]", text))
