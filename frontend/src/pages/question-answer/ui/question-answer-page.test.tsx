import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QuestionAnswerPage } from "./question-answer-page";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  window.location.hash = "";
  vi.unstubAllGlobals();
});

function renderPage(hash: string) {
  window.location.hash = hash;
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <QuestionAnswerPage />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function answer(changes: object) {
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      Response.json({
        question: "Можно ли участвовать двум компаниям?",
        status: "new",
        answer: null,
        created_at: "2026-12-24T10:00:00Z",
        handled_at: null,
        ...changes,
      }),
    ),
  );
}

describe("QuestionAnswerPage", () => {
  it("sends the code from the link in the body and shows the answer", async () => {
    answer({ status: "answered", answer: "Да, можно.", handled_at: "2026-12-25T10:00:00Z" });
    renderPage("secret-code");

    expect(await screen.findByText("Да, можно.")).toBeTruthy();
    expect(screen.getByText(/^Сотрудник фонда, 25 декабря 2026/)).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/assistant/questions/read");
    expect(init?.body).toBe(JSON.stringify({ code: "secret-code" }));
  });

  it("says when there is no answer yet", async () => {
    answer({});
    renderPage("secret-code");
    expect(await screen.findByText("Пока не ответили. Загляните позже.")).toBeTruthy();
  });

  it("shows a closed question", async () => {
    answer({ status: "closed", handled_at: "2026-12-25T10:00:00Z" });
    renderPage("secret-code");
    expect(await screen.findByText("Вопрос закрыт без ответа")).toBeTruthy();
  });

  it("explains a cut link without a request", () => {
    renderPage("");
    expect(screen.getByText("Ссылка неполная")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explains an unknown link", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json(
          { error: { code: "resource.not_found", message: "Не найдено", request_id: "r" } },
          { status: 404 },
        ),
      ),
    );
    renderPage("wrong");
    expect(await screen.findByText("Вопрос не найден")).toBeTruthy();
  });
});
