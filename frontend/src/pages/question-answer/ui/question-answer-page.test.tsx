import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sessionKeys, type UserRole } from "@/entities/session";
import { ToastProvider } from "@/shared/ui";
import { QuestionAnswerPage } from "./question-answer-page";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/questions",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

const fetchMock = vi.fn<typeof fetch>();
const code = "aB3-xY_9kLmNoPqRsTuVwXyZ0123456789abcdefghi";
const link = `${window.location.origin}/ru/questions#${code}`;

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  window.location.hash = "";
  vi.unstubAllGlobals();
});

function sessionOf(role: UserRole) {
  return {
    user: {
      id: "u1",
      email: "user@example.test",
      full_name: "Асель",
      role,
      organization_id: null,
      locale: "ru",
      is_active: true,
    },
  };
}

function renderPage(hash: string, role: UserRole | null = null) {
  window.location.hash = hash;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  queryClient.setQueryData(sessionKeys.current(), role ? sessionOf(role) : null);
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <QuestionAnswerPage />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const record = {
  id: "q1",
  question: "Можно ли участвовать двум компаниям?",
  status: "new",
  answer: null,
  created_at: "2026-12-24T10:00:00Z",
  handled_at: null,
};

function failure(status: number, errorCode: string) {
  return Response.json(
    { error: { code: errorCode, message: "Не найдено", request_id: "r" } },
    { status },
  );
}

function serve(read: () => Response) {
  fetchMock.mockImplementation((input) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.endsWith("/assistant/questions")) {
      return Promise.resolve(Response.json({ code }, { status: 201 }));
    }
    if (url.endsWith("/assistant/my-questions")) {
      return Promise.resolve(Response.json(record, { status: 201 }));
    }
    return Promise.resolve(read());
  });
}

function answer(changes: object) {
  serve(() => Response.json({ ...record, ...changes }));
}

function sentTo(path: string) {
  return fetchMock.mock.calls.filter(([input]) =>
    (input instanceof Request ? input.url : input.toString()).endsWith(path),
  );
}

describe("QuestionAnswerPage", () => {
  it("sends the code from the link in the body and shows the answer", async () => {
    answer({ status: "answered", answer: "Да, можно.", handled_at: "2026-12-25T10:00:00Z" });
    renderPage("secret-code");

    expect(await screen.findByText("Да, можно.")).toBeTruthy();
    expect(screen.getByText(/^Сотрудник фонда, 25 декабря 2026/)).toBeTruthy();
    expect(sentTo("/assistant/questions/read")[0]?.[1]?.body).toBe(
      JSON.stringify({ code: "secret-code" }),
    );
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

  it("offers a new question when the link leads nowhere", async () => {
    serve(() => failure(404, "resource.not_found"));
    renderPage("wrong");

    expect(await screen.findByText("Вопрос не найден")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Задать новый вопрос" }));
    expect(await screen.findByLabelText("Ваш вопрос")).toBeTruthy();
  });

  it("lets a guest ask on the page and keeps the personal link", async () => {
    answer({});
    renderPage("");

    const field = await screen.findByLabelText("Ваш вопрос");
    fireEvent.change(field, { target: { value: record.question } });
    fireEvent.keyDown(field, { key: "Enter" });

    expect(await screen.findByLabelText("Личная ссылка на ответ")).toHaveProperty("value", link);
    expect(window.location.hash).toBe(`#${code}`);
    expect(sentTo("/assistant/questions")[0]?.[1]?.body).toBe(
      JSON.stringify({ question: record.question, locale: "ru" }),
    );
    expect(screen.getByText("Пока не ответили. Загляните позже.")).toBeTruthy();
  });

  it("marks a short question red as soon as the field is left", async () => {
    answer({});
    renderPage("");

    const field = await screen.findByLabelText("Ваш вопрос");
    fireEvent.change(field, { target: { value: "Срок?" } });
    fireEvent.blur(field);
    expect(field.getAttribute("aria-invalid")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Отправить вопрос" }));
    expect(sentTo("/assistant/questions")).toHaveLength(0);
  });

  it("sends the question of an applicant to the cabinet", async () => {
    answer({});
    renderPage("", "applicant");

    const field = await screen.findByLabelText("Ваш вопрос");
    fireEvent.change(field, { target: { value: record.question } });
    fireEvent.click(screen.getByRole("button", { name: "Отправить вопрос" }));

    const mine = await screen.findByRole("link", { name: "Мои вопросы" });
    expect(mine.getAttribute("href")).toBe("/ru/applicant/questions");
    expect(sentTo("/assistant/my-questions")).toHaveLength(1);
    expect(sentTo("/assistant/questions")).toHaveLength(0);
  });

  it("opens an answer by a pasted link and refuses a cut one", async () => {
    answer({ status: "answered", answer: "Да, можно.", handled_at: "2026-12-25T10:00:00Z" });
    renderPage("");

    const field = await screen.findByLabelText("Ссылка на ответ");
    fireEvent.change(field, { target: { value: link.slice(0, link.indexOf("#")) } });
    expect(field.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(field, { target: { value: link } });
    fireEvent.click(screen.getByRole("button", { name: "Открыть ответ" }));
    expect(await screen.findByText("Да, можно.")).toBeTruthy();
  });
});
