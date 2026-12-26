import math
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from threading import Lock

from fastapi import Request

from app.core import clock
from app.core.errors import AppError


@dataclass(frozen=True)
class RateLimitRule:
    group: str
    limit: int
    window_seconds: int


AUTH_RULE = RateLimitRule(group="auth", limit=10, window_seconds=60)
PRECHECK_RULE = RateLimitRule(group="precheck", limit=30, window_seconds=60)
ASSISTANT_MINUTE_RULE = RateLimitRule(group="assistant-minute", limit=10, window_seconds=60)
ASSISTANT_DAY_RULE = RateLimitRule(group="assistant-day", limit=100, window_seconds=86_400)
ASSISTANT_FILE_MINUTE_RULE = RateLimitRule(
    group="assistant-file-minute", limit=5, window_seconds=60
)
ASSISTANT_FILE_DAY_RULE = RateLimitRule(group="assistant-file-day", limit=30, window_seconds=86_400)
RATING_RULE = RateLimitRule(group="assistant-rating", limit=30, window_seconds=60)
QUESTION_HOUR_RULE = RateLimitRule(group="question-hour", limit=5, window_seconds=3600)
QUESTION_DAY_RULE = RateLimitRule(group="question-day", limit=20, window_seconds=86_400)
QUESTION_READ_RULE = RateLimitRule(group="question-read", limit=30, window_seconds=60)
MEETING_NOTES_RULE = RateLimitRule(group="meeting-notes", limit=10, window_seconds=60)
API_KEY_RULE = RateLimitRule(group="api-key", limit=60, window_seconds=60)
PARTNER_RULE = RateLimitRule(group="partner", limit=5, window_seconds=3600)
PROJECT_QUESTION_RULE = RateLimitRule(group="project-question", limit=10, window_seconds=60)
CALENDAR_FILE_RULE = RateLimitRule(group="calendar-file", limit=30, window_seconds=60)


class RateLimiter:
    def __init__(self, *, enabled: bool) -> None:
        self.enabled = enabled
        self._hits: dict[tuple[str, str], deque[float]] = {}
        self._lock = Lock()

    def hit(self, rule: RateLimitRule, client: str) -> int | None:
        if not self.enabled:
            return None
        now = clock.utc_now().timestamp()
        with self._lock:
            hits = self._hits.setdefault((rule.group, client), deque())
            while hits and hits[0] <= now - rule.window_seconds:
                hits.popleft()
            if len(hits) >= rule.limit:
                return max(1, math.ceil(hits[0] + rule.window_seconds - now))
            hits.append(now)
            return None


def rate_limited(rule: RateLimitRule) -> Callable[[Request], None]:
    def dependency(request: Request) -> None:
        limiter: RateLimiter = request.app.state.rate_limiter
        client = request.client.host if request.client else "unknown"
        retry_after = limiter.hit(rule, client)
        if retry_after is not None:
            raise AppError("rate_limit.exceeded", 429, headers={"Retry-After": str(retry_after)})

    return dependency
