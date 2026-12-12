from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.rate_limit import RateLimiter
from app.modules.ai.public import ChainLink, Gateway, LLMRequest, LLMTask, ModelConfig
from app.modules.ai.types import ProviderResponse, ProviderUnavailableError
from tests.api.auth_helpers import CLIENT

URL = "/api/v1/assistant/chat"


class Fixed:
    name = "fixed"

    def __init__(self, text: str | None) -> None:
        self.text = text
        self.requests: list[LLMRequest] = []

    def complete(
        self, _model: ModelConfig, request: LLMRequest, _schema: dict[str, object], /
    ) -> ProviderResponse:
        self.requests.append(request)
        if self.text is None:
            message = "down"
            raise ProviderUnavailableError(message, 503)
        return ProviderResponse(text=self.text)


def use(app: FastAPI, adapter: Fixed) -> None:
    link = ChainLink(adapter, ModelConfig(provider="fixed", model="fixed"))
    app.state.gateway = Gateway({LLMTask.ASSISTANT: [link]}, app.state.database.session_factory)


def test_the_stub_answers_the_demo_question_with_a_citation(client: TestClient) -> None:
    response = client.post(
        URL, json={"message": "Какой максимальный срок инвестиции?", "history": []}, headers=CLIENT
    )

    body = response.json()
    assert response.status_code == 200
    assert body["in_scope"] is True
    assert body["citations"] == ["term"]
    assert "7 лет" in body["answer"]


def test_off_topic_questions_get_the_template_refusal(client: TestClient, app: FastAPI) -> None:
    weather = client.post(URL, json={"message": "Какая завтра погода в Бишкеке?"}, headers=CLIENT)
    use(app, Fixed('{"in_scope": false, "answer": "Хорошая", "citations": ["term"]}'))
    kyrgyz = client.post(
        URL, json={"message": "Эртең күн кандай болот, айтыңызчы?"}, headers=CLIENT
    )

    assert weather.json() == {
        "answer": "Я отвечаю только на вопросы об условиях фонда и подаче заявки. "
        "Задайте вопрос об условиях или откройте страницу условий фонда.",
        "citations": [],
        "in_scope": False,
    }
    assert kyrgyz.json()["answer"].startswith("Мен фонддун шарттары")


def test_the_prompt_uses_the_conditions_and_unknown_citations_are_dropped(
    client: TestClient, app: FastAPI
) -> None:
    adapter = Fixed(
        '{"in_scope": true, "answer": "The share is at most 49%.", "citations": ["share", "moon"]}'
    )
    use(app, adapter)

    response = client.post(
        URL,
        json={
            "message": "What share can the fund take?",
            "history": [
                {"role": "user", "content": "Hello"},
                {"role": "assistant", "content": "Hi, ask about the fund."},
            ],
        },
        headers=CLIENT,
    )

    assert response.json() == {
        "answer": "The share is at most 49%.",
        "citations": ["share"],
        "in_scope": True,
    }
    user = adapter.requests[0].user
    assert "[share] Fund share:" in user
    assert "assistant: Hi, ask about the fund." in user
    assert adapter.requests[0].use_cache is False


def test_failures_and_limits(client: TestClient, app: FastAPI) -> None:
    use(app, Fixed(None))
    down = client.post(URL, json={"message": "Какой срок решения?"}, headers=CLIENT)
    too_long = client.post(
        URL,
        json={"message": "?", "history": [{"role": "user", "content": "x"}] * 7},
        headers=CLIENT,
    )
    app.state.rate_limiter = RateLimiter(enabled=True)
    codes = [
        client.post(URL, json={"message": "Какой срок решения?"}, headers=CLIENT).status_code
        for _ in range(11)
    ]

    assert (down.status_code, down.json()["error"]["code"]) == (503, "ai.unavailable")
    assert too_long.status_code == 422
    assert codes[:10] == [503] * 10
    assert codes[10] == 429
