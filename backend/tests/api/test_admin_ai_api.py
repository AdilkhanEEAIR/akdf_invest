from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core import clock
from app.core.db import Database
from app.modules.ai.models import LLMProviderState
from app.modules.ai.public import LLMRequest, LLMTask, stub_gateway
from tests.api.conftest import StaffLogin

NOW = datetime(2026, 12, 12, 9, 15, tzinfo=UTC)


class Short(BaseModel):
    answer: str


@pytest.fixture
def admin(staff_login: StaffLogin) -> TestClient:
    return staff_login("admin", "admin@example.test")


def test_providers_show_configuration_keys_and_pauses(
    admin: TestClient, db_session: Session
) -> None:
    db_session.add(
        LLMProviderState(
            provider="groq",
            model="openai/gpt-oss-20b",
            consecutive_failures=2,
            cooldown_until=NOW,
            last_error="HTTP 429",
        )
    )
    db_session.commit()

    body = admin.get("/api/v1/admin/ai/providers").json()

    assert body["mode"] == "stub"
    assert len(body["items"]) == 11
    groq = next(item for item in body["items"] if item["model"] == "openai/gpt-oss-20b")
    assert groq["enabled"] is True
    assert groq["has_key"] is False
    assert groq["limits"]["tokens_per_minute"] == 8000
    assert groq["usage"] == {
        "minute": {"requests": 0, "tokens": 0},
        "day": {"requests": 0, "tokens": 0},
    }
    assert groq["last_error"] == "HTTP 429"
    mistral = next(item for item in body["items"] if item["provider"] == "mistral")
    assert mistral["enabled"] is False


def test_the_call_log_is_filtered_and_paged(
    admin: TestClient, migrated_database: Database, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(clock, "utc_now", lambda: NOW)
    gateway = stub_gateway(migrated_database.session_factory)
    request = LLMRequest(
        task=LLMTask.ASSISTANT,
        prompt_version="v1",
        system="Answer.",
        user="Hello",
        max_output_tokens=50,
    )
    gateway.complete(request, Short)
    gateway.complete(request, Short)

    everything = admin.get("/api/v1/admin/ai/calls").json()
    today = admin.get("/api/v1/admin/ai/calls?date_from=2026-12-12&date_to=2026-12-12").json()
    tomorrow = admin.get("/api/v1/admin/ai/calls?date_from=2026-12-13").json()
    failures = admin.get("/api/v1/admin/ai/calls?outcome=rate_limited").json()
    paged = admin.get("/api/v1/admin/ai/calls?page_size=1&task=assistant&provider=stub").json()

    assert everything["total"] == 2
    assert everything["items"][0]["outcome"] == "success"
    assert everything["items"][0]["task"] == "assistant"
    assert today["total"] == 2
    assert tomorrow["total"] == 0
    assert failures["total"] == 0
    assert (paged["total"], len(paged["items"])) == (2, 1)


def test_only_admins_see_the_ai_pages(analyst: TestClient) -> None:
    assert analyst.get("/api/v1/admin/ai/providers").status_code == 403
    assert analyst.get("/api/v1/admin/ai/calls").status_code == 403
