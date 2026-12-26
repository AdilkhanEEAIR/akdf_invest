from datetime import date

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.modules.correspondence.models import LetterDirection

PREFIXES = {LetterDirection.INCOMING: "IN", LetterDirection.OUTGOING: "OUT"}
NEXT = text(
    "INSERT INTO letter_number_counters (year, direction, last) VALUES (:year, :direction, 1) "
    "ON CONFLICT (year, direction) DO UPDATE SET last = letter_number_counters.last + 1 "
    "RETURNING last"
)


def next_number(session: Session, direction: LetterDirection, day: date) -> str:
    last = session.execute(NEXT, {"year": day.year, "direction": direction.value}).scalar_one()
    return f"{PREFIXES[direction]}-{day.year}-{last:04d}"
