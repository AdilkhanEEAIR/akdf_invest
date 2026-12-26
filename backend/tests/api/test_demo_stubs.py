import pytest
from fastapi import FastAPI
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.storage import FileStorage
from app.modules.ai.adapters.stub import STUB_DIR, StubAdapter, input_hash
from app.modules.ai.draft_service import conclusion_draft, request_draft
from app.modules.ai.project_questions import QuestionInput, ask_question
from app.modules.ai.types import LLMRequest, ModelConfig, ProviderResponse
from app.modules.applications.models import Application
from app.modules.auth.public import AuthService
from app.modules.scoring.public import train_and_register
from app.modules.users.models import User
from app.modules.users.public import get_user
from app.seed import seed
from tests.api.test_text_extraction import run_jobs

QUESTIONS = (
    "Кому будут продавать продукцию?",
    "Сколько постоянных рабочих мест появится?",
    "Какие риски названы в плане?",
)
WITH_PLAN = ("Переработка плодов и ягод", "Малая ГЭС", "Развлекательный центр")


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
    train_and_register(db_session, settings.models_dir, rows=1000, seed=42)
    seed(
        db_session,
        AuthService(db_session, settings),
        "demo-password-123",
        FileStorage(settings.storage_dir),
    )
    run_jobs(app)
    analyst = db_session.scalars(select(User.id).where(User.role == "analyst")).first()
    assert analyst is not None
    drafts = {}
    for application in db_session.scalars(
        select(Application).where(Application.status == "in_review")
    ).all():
        request_draft(db_session, application.id, analyst)
        drafts[application.title] = application.id
    run_jobs(app)
    db_session.expire_all()
    asker = get_user(db_session, analyst)
    assert asker is not None
    for name in WITH_PLAN:
        for text in QUESTIONS:
            data = QuestionInput(question=text)
            answer = ask_question(db_session, app.state.gateway, asker, drafts[name], data)
            assert answer.statements, (name, text)
            assert all(item.text for item in answer.statements), (name, text)
            statement = any("bank-statement" in file for file in answer.unread)
            assert statement == (name != WITH_PLAN[2])

    prepared = {
        path.relative_to(STUB_DIR).as_posix()
        for path in STUB_DIR.glob("*/*.json")
        if path.name != "default.json" and path.parent.name not in {"assistant", "meeting_notes"}
    }
    assert len(prepared) == 31
    assert prepared - asked == set()
    unverified = {}
    for title, application_id in drafts.items():
        draft = conclusion_draft(db_session, application_id).draft
        assert draft is not None
        assert draft.content is not None
        unverified[title] = [item.text for item in draft.content.unverified]
    assert unverified == {
        "Переработка плодов и ягод": [],
        "Малая ГЭС": ["30%"],
        "Развлекательный центр": [],
        "Хранилище": [],
        "Мастерская войлока": [],
    }
