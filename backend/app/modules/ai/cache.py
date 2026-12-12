import hashlib
import json
from dataclasses import dataclass
from datetime import timedelta

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core import clock
from app.modules.ai.models import LLMCacheEntry
from app.modules.ai.types import LLMRequest, LLMTask

SEPARATOR = "\x1f"


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def cache_key(request: LLMRequest, schema: type[BaseModel]) -> str:
    schema_hash = _sha256(json.dumps(schema.model_json_schema(), sort_keys=True))
    parts = (
        request.task.value,
        request.prompt_version,
        schema.__name__,
        schema_hash,
        request.system,
        request.user,
    )
    return _sha256(SEPARATOR.join(parts))


def cache_allowed(request: LLMRequest) -> bool:
    return request.use_cache and request.task is not LLMTask.ASSISTANT


@dataclass(frozen=True)
class CachedAnswer:
    response: dict[str, object]
    provider: str
    model: str


class ResponseCache:
    def __init__(self, journal: sessionmaker[Session], ttl_days: int) -> None:
        self.journal = journal
        self.ttl = timedelta(days=ttl_days)

    def get(self, key: str) -> CachedAnswer | None:
        with self.journal() as session:
            entry = session.scalars(
                select(LLMCacheEntry).where(LLMCacheEntry.cache_key == key)
            ).one_or_none()
            if entry is None or (entry.expires_at and entry.expires_at <= clock.utc_now()):
                return None
            entry.hit_count += 1
            answer = CachedAnswer(dict(entry.response), entry.provider, entry.model)
            session.commit()
            return answer

    def put(self, key: str, task: LLMTask, data: BaseModel, provider: str, model: str) -> None:
        expires_at = clock.utc_now() + self.ttl
        with self.journal() as session:
            entry = session.scalars(
                select(LLMCacheEntry).where(LLMCacheEntry.cache_key == key)
            ).one_or_none()
            if entry is None:
                entry = LLMCacheEntry(cache_key=key, task=task.value, hit_count=0)
                session.add(entry)
            entry.response = data.model_dump(mode="json")
            entry.provider = provider
            entry.model = model
            entry.expires_at = expires_at
            session.commit()
