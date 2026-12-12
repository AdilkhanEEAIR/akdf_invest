import re
from datetime import date, datetime

MARKER = re.compile(r"\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}")
TABLE_MARKER = re.compile(r"^\s*\{\{\s*#([a-zA-Z0-9_.]+)\s*\}\}")

Context = dict[str, object]


def lookup(context: Context, path: str, item: Context | None = None) -> object:
    if item is not None and "." not in path and path in item:
        return item[path]
    current: object = context
    for part in path.split("."):
        if not isinstance(current, dict):
            return None
        current = current.get(part)
    return current


def format_number(value: float, locale: str) -> str:
    if float(value).is_integer():
        text = f"{int(value):,}"
    else:
        text = f"{value:,.2f}".rstrip("0").rstrip(".")
    if locale == "en":
        return text
    return text.replace(",", "\u00a0").replace(".", ",")


def _scalar(value: object, locale: str) -> str:
    if isinstance(value, bool):
        return str(value).lower()
    if isinstance(value, int | float):
        return format_number(value, locale)
    if isinstance(value, datetime):
        return value.strftime("%d.%m.%Y %H:%M")
    if isinstance(value, date):
        return value.strftime("%d.%m.%Y")
    return str(value)


def format_value(value: object, locale: str, missing: str) -> str:
    if value is None or value in ("", []):
        return missing
    if isinstance(value, list):
        return ", ".join(format_value(entry, locale, missing) for entry in value)
    return _scalar(value, locale)


def render_text(
    text: str, context: Context, locale: str, missing: str, item: Context | None = None
) -> str:
    return MARKER.sub(
        lambda match: format_value(lookup(context, match.group(1), item), locale, missing), text
    )


def single_marker(text: str) -> str | None:
    match = MARKER.fullmatch(text.strip())
    return match.group(1) if match else None


def table_path(text: str) -> str | None:
    match = TABLE_MARKER.match(text)
    return match.group(1) if match else None


def strip_table_marker(text: str) -> str:
    return TABLE_MARKER.sub("", text, count=1)


def items_at(context: Context, path: str) -> list[Context]:
    value = lookup(context, path)
    if not isinstance(value, list):
        return []
    return [entry if isinstance(entry, dict) else {"text": entry} for entry in value]


def has_markers(text: str) -> bool:
    return bool(MARKER.search(text) or TABLE_MARKER.search(text))
