import pytest
from fastapi import FastAPI
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.storage import FileStorage
from app.modules.ai.adapters.stub import STUB_DIR, StubAdapter, input_hash
from app.modules.ai.types import LLMRequest, ModelConfig, ProviderResponse
from app.modules.auth.public import AuthService
from app.seed import seed
from tests.api.test_text_extraction import run_jobs


@pytest.mark.usefixtures("client")
def test_every_prepared_stub_response_answers_a_demo_request(
    app: FastAPI, db_session: Session, settings: Settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    asked: set[str] = set()
    complete = StubAdapter.complete

    def recording(
        self: StubAdapter,
        model: ModelConfig,
        request: LLMRequest,
        schema: dict[str, object],
        /,
    ) -> ProviderResponse:
        asked.add(f"{request.task.value}/{input_hash(request)}.json")
        return complete(self, model, request, schema)

    monkeypatch.setattr(StubAdapter, "complete", recording)
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )
    run_jobs(app)

    prepared = {
        path.relative_to(STUB_DIR).as_posix()
        for path in STUB_DIR.glob("*/*.json")
        if path.name != "default.json" and path.parent.name != "assistant"
    }
    assert len(prepared) == 10
    assert prepared - asked == set()
