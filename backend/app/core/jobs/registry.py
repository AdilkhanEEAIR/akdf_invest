from collections.abc import Callable
from typing import Any

from sqlalchemy.orm import Session

from app.core.jobs.models import Job

Handler = Callable[[Session, Job], dict[str, Any] | None]


class PermanentJobError(Exception):
    def __init__(self, code: str, message: str = "") -> None:
        super().__init__(message or code)
        self.code = code


class JobRegistry:
    def __init__(self) -> None:
        self._handlers: dict[str, Handler] = {}

    def register(self, kind: str, handler: Handler) -> None:
        self._handlers[kind] = handler

    def handler_for(self, kind: str) -> Handler | None:
        return self._handlers.get(kind)

    def kinds(self) -> frozenset[str]:
        return frozenset(self._handlers)
