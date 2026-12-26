import re
from datetime import date
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.core.errors import AppError
from app.core.privacy import hide_personal
from app.modules.ai.extraction import quote_on_page
from app.modules.ai.note_dates import due_date
from app.modules.ai.prompts import meeting_notes as prompt
from app.modules.ai.types import AllProvidersFailedError, LLMGateway, LLMRequest, LLMTask

WORD = re.compile(r"[^\W\d_]+")
ROLE = re.compile(r"\s*(?:,|\(|\s[-–—]\s)")
NAME_ENDING = 2
SHORTEST_STEM = 3


class NotesInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    text: str = Field(min_length=50, max_length=40_000)
    happened_on: date


class FoundDecision(BaseModel):
    text: str = Field(min_length=1, max_length=300)
    quote: str = Field(max_length=400)


class FoundTask(FoundDecision):
    owner: str | None = Field(default=None, max_length=150)
    due_quote: str | None = Field(default=None, max_length=150)


class FoundNotes(BaseModel):
    summary: str = Field(min_length=1, max_length=800)
    participants: list[str] = Field(default_factory=list, max_length=20)
    decisions: list[FoundDecision] = Field(default_factory=list, max_length=10)
    tasks: list[FoundTask] = Field(default_factory=list, max_length=15)


class NoteDecision(BaseModel):
    text: str
    quote: str
    verified: bool


class NoteTask(NoteDecision):
    owner: str | None
    due_on: date | None
    due_quote: str | None


class MeetingNotes(BaseModel):
    summary: str
    participants: list[str]
    decisions: list[NoteDecision]
    tasks: list[NoteTask]


def _named(person: str, notes: str) -> bool:
    known = {word.casefold() for word in WORD.findall(notes)}
    stems = [
        word.casefold()[: max(SHORTEST_STEM, len(word) - NAME_ENDING)]
        for word in WORD.findall(person)
        if len(word) >= SHORTEST_STEM
    ]
    return bool(stems) and all(any(word.startswith(stem) for word in known) for stem in stems)


def _participants(people: list[str], notes: str) -> list[str]:
    known = []
    for person in people:
        name = ROLE.split(person, maxsplit=1)[0].strip()
        if _named(name, notes):
            known.append(person if _named(person, notes) else name)
    return list(dict.fromkeys(known))


def checked(found: FoundNotes, notes: str, happened_on: date) -> MeetingNotes:
    def is_in_notes(quote: str | None) -> bool:
        return quote_on_page(quote, 1, {1: notes})

    tasks = []
    for task in found.tasks:
        due_quote = task.due_quote if is_in_notes(task.due_quote) else None
        tasks.append(
            NoteTask(
                text=task.text,
                quote=task.quote,
                verified=is_in_notes(task.quote),
                owner=task.owner if task.owner and _named(task.owner, notes) else None,
                due_on=due_date(due_quote, happened_on) if due_quote else None,
                due_quote=due_quote,
            )
        )
    return MeetingNotes(
        summary=found.summary,
        participants=_participants(found.participants, notes),
        decisions=[
            NoteDecision(text=item.text, quote=item.quote, verified=is_in_notes(item.quote))
            for item in found.decisions
        ],
        tasks=tasks,
    )


def read_notes(gateway: LLMGateway, application_id: UUID, data: NotesInput) -> MeetingNotes:
    notes = hide_personal(data.text.replace("\r\n", "\n"))
    request = LLMRequest(
        task=LLMTask.MEETING_NOTES,
        prompt_version=prompt.PROMPT_VERSION,
        system=prompt.SYSTEM,
        user=prompt.build_user(notes),
        max_output_tokens=prompt.MAX_OUTPUT_TOKENS,
        application_id=application_id,
        use_cache=False,
    )
    try:
        answer = gateway.complete(request, FoundNotes)
    except AllProvidersFailedError as error:
        raise AppError("ai.unavailable", 503) from error
    return checked(answer.data, notes, data.happened_on)
