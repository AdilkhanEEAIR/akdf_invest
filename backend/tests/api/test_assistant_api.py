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


def test_the_minimum_amount_comes_from_the_fund_conditions(client: TestClient) -> None:
    response = client.post(
        URL, json={"message": "Какая минимальная сумма инвестиции?", "history": []}, headers=CLIENT
    )

    body = response.json()
    assert response.status_code == 200
    assert body["citations"] == ["amount", "contribution"]
    assert "200\u00a0000" in body["answer"]
    assert "51%" in body["answer"]


def test_a_question_without_an_answer_can_go_to_a_person(client: TestClient) -> None:
    question = "Можно ли участвовать двум компаниям в одном проекте?"
    response = client.post(URL, json={"message": question, "history": []}, headers=CLIENT)

    body = response.json()
    assert (body["in_scope"], body["needs_person"], body["citations"]) == (True, True, [])
    assert "сотруднику" in body["answer"]


def test_off_topic_questions_get_a_short_refusal(client: TestClient, app: FastAPI) -> None:
    weather = client.post(URL, json={"message": "Какая завтра погода в Бишкеке?"}, headers=CLIENT)
    use(app, Fixed('{"in_scope": false, "answer": "", "citations": ["term"]}'))
    kyrgyz = client.post(
        URL, json={"message": "Эртең күн кандай болот, айтыңызчы?"}, headers=CLIENT
    )
    polite = "Я помогаю только с условиями фонда. Спросите, например, о сроке инвестиции."
    use(app, Fixed(f'{{"in_scope": false, "answer": "{polite}", "citations": ["term"]}}'))
    worded = client.post(URL, json={"message": "Как сварить плов?"}, headers=CLIENT)
    use(app, Fixed(f'{{"in_scope": false, "answer": "{"x" * 401}", "citations": []}}'))
    rambling = client.post(URL, json={"message": "Расскажи анекдот"}, headers=CLIENT)
    use(app, Fixed('{"in_scope": false, "answer": "I only help with the fund.", "citations": []}'))
    english = client.post(URL, json={"message": "Как сварить плов?"}, headers=CLIENT)

    assert weather.json() == {
        "answer": "Я отвечаю только на вопросы об условиях фонда и подаче заявки. "
        "Задайте вопрос об условиях или откройте страницу условий фонда.",
        "citations": [],
        "in_scope": False,
        "needs_person": False,
        "sources": [],
        "dialog_id": None,
    }
    assert kyrgyz.json()["answer"].startswith("Мен фонддун шарттары")
    assert worded.json() == {
        "answer": polite,
        "citations": [],
        "in_scope": False,
        "needs_person": False,
        "sources": [],
        "dialog_id": None,
    }
    assert rambling.json()["answer"].startswith("Я отвечаю только")
    assert english.json()["answer"].startswith("Я отвечаю только")


def test_greetings_get_an_answer_and_latin_follows_the_interface(
    client: TestClient, app: FastAPI
) -> None:
    adapter = Fixed(
        '{"in_scope": true, "small_talk": true, "answer": "Здравствуйте! Спросите о доле фонда."}'
    )
    use(app, adapter)

    response = client.post(
        URL, json={"message": "ghbdtn"}, headers={**CLIENT, "Accept-Language": "ru"}
    )

    assert response.json() == {
        "answer": "Здравствуйте! Спросите о доле фонда.",
        "citations": [],
        "in_scope": True,
        "needs_person": False,
        "sources": [],
        "dialog_id": None,
    }
    assert "[share] Доля фонда:" in adapter.requests[0].user
    assert adapter.requests[0].system.endswith("Write the answer in Russian.")
    assert "АКФР" in adapter.requests[0].system
    assert adapter.requests[0].temperature == 0.4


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
        headers={**CLIENT, "Accept-Language": "en"},
    )

    body = response.json()
    assert body.pop("dialog_id") is not None
    assert body == {
        "answer": "The share is at most 49%.",
        "citations": ["share"],
        "in_scope": True,
        "needs_person": False,
        "sources": [],
    }
    user = adapter.requests[0].user
    assert "[share] Fund share:" in user
    assert "[amount] Investment amount: The fund invests from 200,000" in user
    assert "[contribution] Own contribution:" in user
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
