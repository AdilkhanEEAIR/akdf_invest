import re
from collections.abc import Iterable
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

NUMBER = re.compile(
    r"(?<![\w.,])(?<![^\W\d_]-)"
    r"(?P<whole>\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)|\d{1,3}(?:,\d{3}){2,}(?!\d)|\d+)"
    r"(?:[.,](?P<fraction>\d+))?"
    r"(?:\s*(?P<unit>%|процент\w*|тыс\w*\.?|млн\.?|млрд\.?|миллион\w*|миллиард\w*))?",
    re.IGNORECASE,
)
SCALES = (
    ("тыс", Decimal(1_000)),
    ("млн", Decimal(1_000_000)),
    ("миллион", Decimal(1_000_000)),
    ("млрд", Decimal(1_000_000_000)),
    ("миллиард", Decimal(1_000_000_000)),
)


@dataclass(frozen=True)
class WrittenNumber:
    text: str
    value: Decimal
    step: Decimal
    is_percent: bool


def _scale(unit: str) -> Decimal:
    return next((scale for prefix, scale in SCALES if unit.startswith(prefix)), Decimal(1))


def written_numbers(text: str) -> list[WrittenNumber]:
    found = []
    for match in NUMBER.finditer(text):
        whole = re.sub(r"\D", "", match["whole"])
        fraction = match["fraction"] or ""
        unit = (match["unit"] or "").lower()
        scale = _scale(unit)
        found.append(
            WrittenNumber(
                text=match[0].strip(),
                value=Decimal(f"{whole}.{fraction or 0}") * scale,
                step=scale.scaleb(-len(fraction)),
                is_percent=unit.startswith(("%", "процент")),
            )
        )
    return found


def _rounded(value: Decimal, step: Decimal) -> Decimal:
    return (value / step).quantize(Decimal(1), rounding=ROUND_HALF_UP)


def _supports(source: WrittenNumber, number: WrittenNumber) -> bool:
    return source.is_percent == number.is_percent and _rounded(
        source.value, number.step
    ) == _rounded(number.value, number.step)


def unsupported_numbers(text: str, allowed: Iterable[WrittenNumber]) -> list[str]:
    sources = list(allowed)
    unknown = [
        number.text
        for number in written_numbers(text)
        if not any(_supports(source, number) for source in sources)
    ]
    return list(dict.fromkeys(unknown))
