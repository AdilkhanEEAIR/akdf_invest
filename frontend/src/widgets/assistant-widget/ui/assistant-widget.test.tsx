import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sessionKeys, type UserRole } from "@/entities/session";
import { openAssistant } from "@/features/assistant-chat";
import { AssistantWidget } from "./assistant-widget";

const fetchMock = vi.fn<typeof fetch>();
const bodies: unknown[] = [];
let failing = false;
let needsPerson = false;
let limited = false;
let extras: object = {};
let gate: Promise<void> = Promise.resolve();
const uploads: string[] = [];
const asked: { url: string; body: unknown }[] = [];
const saved = {
  id: "q1",
  question: "Можно ли участвовать двум компаниям?",
  status: "new",
  answer: null,
  created_at: "2026-12-25T10:00:00Z",
  handled_at: null,
};

class FakeUpload {
  status = 0;
  statusText = "";
  responseText = "";
  withCredentials = false;
  upload = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private path = "";

  open(_method: string, path: string) {
    this.path = path;
  }

  setRequestHeader() {
    return undefined;
  }

  getResponseHeader() {
    return null;
  }

  send() {
    uploads.push(this.path);
    this.status = 200;
    this.responseText = JSON.stringify({
      name: "plan.pdf",
      text: "Business plan",
      chars: 120,
      truncated: false,
    });
    this.onload?.();
  }
}

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.endsWith("/questions") || url.endsWith("/my-questions")) {
      asked.push({ url, body: typeof init?.body === "string" ? JSON.parse(init.body) : null });
      return Promise.resolve(
        limited
          ? Response.json(
              { error: { code: "rate_limit.exceeded", message: "Слишком часто", request_id: "r" } },
              { status: 429 },
            )
          : Response.json(url.endsWith("/my-questions") ? saved : { code: "secret-code" }),
      );
    }
    if (url.endsWith("/rating")) {
      asked.push({ url, body: typeof init?.body === "string" ? JSON.parse(init.body) : null });
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (typeof init?.body === "string") {
      bodies.push(JSON.parse(init.body));
    }
    const down = failing;
    return gate.then(() =>
      down
        ? Response.json(
            { error: { code: "ai.unavailable", message: "Помощник недоступен", request_id: "r" } },
            { status: 503 },
          )
        : Response.json({
            answer: "Не более 7 лет.",
            citations: ["term"],
            in_scope: true,
            needs_person: needsPerson,
            ...extras,
          }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  bodies.length = 0;
  failing = false;
  needsPerson = false;
  limited = false;
  extras = {};
  asked.length = 0;
  gate = Promise.resolve();
  uploads.length = 0;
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

function renderWidget(role: UserRole | null = null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity }, mutations: { retry: false } },
  });
  queryClient.setQueryData(sessionKeys.current(), role ? sessionOf(role) : null);
  return render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={queryClient}>
        <AssistantWidget />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function filePicker(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector("input[type=file]");
  if (!(input instanceof HTMLInputElement)) {
    throw new Error("file input is missing");
  }
  return input;
}

function ask(text: string) {
  fireEvent.change(screen.getByLabelText("Вопрос помощнику"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Отправить" }));
}

describe("AssistantWidget", () => {
  it("answers with conditions and sends the history with the next question", async () => {
    renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    ask("Какой срок инвестиции?");

    expect(await screen.findByText("Не более 7 лет.")).toBeTruthy();
    expect(screen.getByText("Пункты условий: term")).toBeTruthy();
    ask("А доля?");
    await screen.findAllByText("Не более 7 лет.");

    expect(bodies[1]).toEqual({
      message: "А доля?",
      history: [
        { role: "user", content: "Какой срок инвестиции?" },
        { role: "assistant", content: "Не более 7 лет." },
      ],
    });
  });

  it("sends on Enter, keeps Shift+Enter for a new line and hides the launcher", async () => {
    renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Задать вопрос" })).toBeNull();
    });
    const field = screen.getByLabelText("Вопрос помощнику");
    fireEvent.change(field, { target: { value: "Какой срок инвестиции?" } });
    fireEvent.keyDown(field, { key: "Enter", shiftKey: true });
    expect(bodies).toHaveLength(0);
    fireEvent.keyDown(field, { key: "Enter" });

    expect(await screen.findByText("Не более 7 лет.")).toBeTruthy();
    expect(bodies[bodies.length - 1]).toEqual({ message: "Какой срок инвестиции?", history: [] });
  });

  it("shows the question in the feed and clears the field before the answer", async () => {
    let open: () => void = () => undefined;
    gate = new Promise<void>((resolve) => {
      open = () => {
        resolve();
      };
    });
    renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    const field = screen.getByLabelText<HTMLTextAreaElement>("Вопрос помощнику");
    fireEvent.change(field, { target: { value: "Как дела?" } });
    fireEvent.keyDown(field, { key: "Enter" });

    expect(screen.getByText("Как дела?")).toBeTruthy();
    expect(field.value).toBe("");
    expect(screen.getByRole("status")).toBeTruthy();
    open();
    expect(await screen.findByText("Не более 7 лет.")).toBeTruthy();
  });

  it("reads an attached file and sends its text with the question", async () => {
    vi.stubGlobal("XMLHttpRequest", FakeUpload);
    const { container } = renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    fireEvent.change(filePicker(container), {
      target: { files: [new File(["%PDF-1.4"], "plan.pdf", { type: "application/pdf" })] },
    });

    expect(await screen.findByText("120 знаков")).toBeTruthy();
    ask("Подходит ли план?");
    expect(await screen.findByText("Не более 7 лет.")).toBeTruthy();
    expect(uploads).toEqual(["/api/v1/assistant/document"]);
    expect(bodies[bodies.length - 1]).toEqual({
      message: "Подходит ли план?",
      history: [],
      document: { name: "plan.pdf", text: "Business plan" },
    });
    expect(screen.getByText("В разговоре: plan.pdf")).toBeTruthy();
  });

  it("keeps a wrong file type in the browser", () => {
    vi.stubGlobal("XMLHttpRequest", FakeUpload);
    const { container } = renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    fireEvent.change(filePicker(container), {
      target: { files: [new File(["MZ"], "tool.exe")] },
    });

    expect(screen.getByRole("alert").textContent).toBe("Подходят только файлы PDF и DOCX");
    expect(uploads).toEqual([]);
  });

  it("asks a suggested question in one click", async () => {
    renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    fireEvent.click(screen.getByRole("button", { name: "Какие отрасли в приоритете?" }));

    expect(await screen.findByText("Не более 7 лет.")).toBeTruthy();
    expect(bodies[bodies.length - 1]).toEqual({
      message: "Какие отрасли в приоритете?",
      history: [],
    });
  });

  it("opens from another button and gives the focus back to it", async () => {
    renderWidget();
    const button = document.createElement("button");
    document.body.append(button);

    act(() => {
      openAssistant(button);
    });
    expect(screen.getByRole("dialog", { name: "Помощник фонда" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Закрыть" }));

    await waitFor(() => {
      expect(document.activeElement).toBe(button);
    });
    button.remove();
  });

  it("points to the conditions page when the assistant is down", async () => {
    failing = true;
    renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    ask("Какой срок решения?");

    expect(await screen.findByText("Помощник временно недоступен.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Открыть условия фонда" })).toBeTruthy();
    expect(screen.getByText("Какой срок решения?")).toBeTruthy();
    failing = false;
    fireEvent.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByText("Не более 7 лет.")).toBeTruthy();
    expect(bodies[bodies.length - 1]).toEqual({ message: "Какой срок решения?", history: [] });
  });

  it("passes a question to a person and gives the guest a link", async () => {
    needsPerson = true;
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    ask("Можно ли участвовать двум компаниям?");
    const field = await screen.findByRole("textbox", { name: "Вопрос сотруднику" });
    expect(field).toHaveProperty("value", "Можно ли участвовать двум компаниям?");
    fireEvent.click(screen.getByRole("button", { name: "Отправить вопрос" }));

    const link = await screen.findByLabelText("Ссылка на ответ");
    const address = `${window.location.origin}/ru/questions#secret-code`;
    expect(link).toHaveProperty("value", address);
    expect(asked).toEqual([
      {
        url: "/api/v1/assistant/questions",
        body: { question: "Можно ли участвовать двум компаниям?", locale: "ru" },
      },
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Скопировать" }));
    expect(await screen.findByRole("button", { name: "Скопировано" })).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(address);

    needsPerson = false;
    ask("А срок?");
    await waitFor(() => {
      expect(bodies).toHaveLength(2);
    });
    expect(JSON.stringify(bodies[1])).not.toContain("secret-code");
    expect(screen.getByLabelText("Ссылка на ответ")).toBeTruthy();
  });

  it("sends the question of an applicant to the cabinet", async () => {
    renderWidget("applicant");

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    ask("Срок?");
    fireEvent.click(await screen.findByRole("button", { name: "Спросить сотрудника" }));
    const field = screen.getByRole("textbox", { name: "Вопрос сотруднику" });
    expect(document.activeElement).toBe(field);
    fireEvent.click(screen.getByRole("button", { name: "Отправить вопрос" }));
    expect(screen.getByRole("alert").textContent).toContain("хотя бы 10 символов");
    fireEvent.change(field, { target: { value: "Можно ли продлить срок ответа?" } });
    fireEvent.click(screen.getByRole("button", { name: "Отправить вопрос" }));

    const link = await screen.findByRole("link", { name: "Мои вопросы" });
    expect(link.getAttribute("href")).toBe("/ru/applicant/questions");
    expect(asked.map((item) => item.url)).toEqual(["/api/v1/assistant/my-questions"]);
  });

  it("keeps the text when there are too many questions and can be declined", async () => {
    needsPerson = true;
    limited = true;
    renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    ask("Можно ли участвовать двум компаниям?");
    fireEvent.click(await screen.findByRole("button", { name: "Отправить вопрос" }));

    expect((await screen.findByRole("alert")).textContent).toContain("не больше пяти вопросов");
    expect(screen.getByRole("textbox", { name: "Вопрос сотруднику" })).toHaveProperty(
      "value",
      "Можно ли участвовать двум компаниям?",
    );
    fireEvent.click(screen.getByRole("button", { name: "Не нужно" }));
    expect(screen.queryByRole("textbox", { name: "Вопрос сотруднику" })).toBeNull();
    expect(screen.getByRole("button", { name: "Спросить сотрудника" })).toBeTruthy();
  });

  it("offers a person when the assistant is down", async () => {
    failing = true;
    renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    ask("Какой срок решения?");
    fireEvent.click(await screen.findByRole("button", { name: "Спросить сотрудника" }));

    expect(screen.getByRole("textbox", { name: "Вопрос сотруднику" })).toBeTruthy();
  });

  it("shows the source and saves the rating", async () => {
    extras = {
      sources: [{ title: "Памятка", url: "https://example.org/a", checked_on: "2026-12-12" }],
      dialog_id: "d1",
    };
    renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    ask("Заверять план у нотариуса?");
    const source = await screen.findByRole("link", { name: /^Памятка/ });
    expect(source.getAttribute("href")).toBe("https://example.org/a");
    expect(screen.getByText(/проверено 12 дек/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Полезно" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Полезно" }).getAttribute("aria-pressed")).toBe(
        "true",
      );
    });
    expect(screen.queryByRole("textbox", { name: "Вопрос сотруднику" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Не помогло" }));

    expect(await screen.findByRole("textbox", { name: "Вопрос сотруднику" })).toBeTruthy();
    expect(asked).toEqual([
      { url: "/api/v1/assistant/dialogs/d1/rating", body: { rating: "up" } },
      { url: "/api/v1/assistant/dialogs/d1/rating", body: { rating: "down" } },
    ]);
  });

  it("has no rating without a saved question", async () => {
    renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    ask("Привет");

    expect(await screen.findByText("Не более 7 лет.")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Оценка ответа" })).toBeNull();
  });

  it("does not offer staff to ask themselves", async () => {
    needsPerson = true;
    renderWidget("analyst");

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    ask("Какой срок?");

    expect(await screen.findByText("Не более 7 лет.")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Вопрос сотруднику" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Спросить сотрудника" })).toBeNull();
  });
});
