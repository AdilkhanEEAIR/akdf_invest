import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { AdminKnowledgePage } from "./admin-knowledge-page";

const fetchMock = vi.fn<typeof fetch>();
const sent: { method: string; url: string; body: unknown }[] = [];
let refuse: { status: number; details: { field: string; code: string; message: string }[] } | null =
  null;

const text = (question: string) => ({ question, answer: "Ответ" });
const article = (id: string, changes: object = {}) => ({
  id,
  texts: { ru: text(`Вопрос ${id}`), ky: text("Суроо"), en: text("Question") },
  source_title: "Памятка",
  source_url: "https://example.org",
  checked_on: "2026-12-12",
  review_due_on: "2027-06-12",
  status: "published",
  is_overdue: false,
  version: 3,
  updated_at: "2026-12-12T08:00:00Z",
  updated_by: "Админ",
  ...changes,
});
const question = {
  id: "q1",
  question: "Можно ли участвовать вдвоём?",
  locale: "ru",
  outcome: "no_answer",
  rating: null,
  created_at: "2026-12-20T08:00:00Z",
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  refuse = null;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input).replace("/api/v1/admin/knowledge", "");
    const method = init?.method ?? "GET";
    if (method === "GET") {
      return Promise.resolve(
        Response.json(
          url.startsWith("/questions")
            ? { items: [question], page: 1, page_size: 20, total: 1 }
            : {
                items: [
                  article("1", { is_overdue: true }),
                  article("2", { status: "draft" }),
                  article("3"),
                ],
              },
        ),
      );
    }
    const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    sent.push({ method, url, body });
    if (refuse) {
      return Promise.resolve(
        Response.json(
          { error: { code: "validation.failed", message: "x", details: refuse.details } },
          { status: refuse.status },
        ),
      );
    }
    return Promise.resolve(
      method === "DELETE" || url.endsWith("/handled")
        ? new Response(null, { status: 204 })
        : Response.json({ ...article("9"), ...(body as object) }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  sent.length = 0;
  vi.unstubAllGlobals();
});

function renderPage() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <AdminKnowledgePage />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("AdminKnowledgePage", () => {
  it("lists articles with their state and links to the providers", async () => {
    renderPage();

    expect(await screen.findByText("Помощник пользуется 2 статьями")).toBeTruthy();
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Пора проверить"),
        expect.stringContaining("Черновик"),
        expect.stringContaining("Опубликована"),
      ]),
    );
    expect(screen.getByRole("link", { name: "Провайдеры" }).getAttribute("href")).toBe(
      "/ru/admin/ai",
    );
  });

  it("opens the language where the published text is missing", async () => {
    refuse = {
      status: 422,
      details: [{ field: "texts.ky.answer", code: "required", message: "required" }],
    };
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Новая статья" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Новая статья" }));
    fireEvent.change(dialog.getByLabelText("Вопрос"), { target: { value: "Сколько ждать?" } });
    fireEvent.click(dialog.getByRole("button", { name: "Опубликовать" }));

    expect(await dialog.findByText("Заполните поле")).toBeTruthy();
    expect(dialog.getByRole("tab", { name: "Кыргызский" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(dialog.getByText("Не заполнено: Русский, Кыргызский, Английский")).toBeTruthy();
    fireEvent.change(dialog.getByLabelText("Ответ"), { target: { value: "Два месяца" } });
    expect(dialog.queryByText("Заполните поле")).toBeNull();
    expect(sent[0]?.body).toMatchObject({
      status: "published",
      checked_on: null,
      texts: { ru: { question: "Сколько ждать?", answer: "" } },
    });
  });

  it("unpublishes an article with its version", async () => {
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Вопрос 3" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Статья" }));
    expect(dialog.queryByRole("button", { name: "Удалить черновик" })).toBeNull();
    fireEvent.click(dialog.getByRole("button", { name: "Снять с публикации" }));

    expect(await screen.findByText("Статья снята с публикации")).toBeTruthy();
    expect(sent[0]).toMatchObject({
      method: "PUT",
      url: "/articles/3",
      body: { status: "draft", version: 3 },
    });
  });

  it("asks before closing a changed article", async () => {
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Вопрос 2" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Статья" }));
    fireEvent.change(dialog.getByLabelText("Ответ"), { target: { value: "Новый ответ" } });
    fireEvent.click(dialog.getByRole("button", { name: "Закрыть панель" }));
    const warning = within(await screen.findByRole("alertdialog"));
    fireEvent.click(warning.getByRole("button", { name: "Закрыть" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(sent).toEqual([]);
  });

  it("turns a question into an article and removes it from the list", async () => {
    renderPage();

    fireEvent.click(await screen.findByRole("tab", { name: "Вопросы без ответа 1" }));
    fireEvent.click(await screen.findByRole("button", { name: "Написать статью" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Новая статья" }));
    expect(dialog.getByLabelText("Вопрос")).toHaveProperty("value", question.question);
    fireEvent.click(dialog.getByRole("button", { name: "Опубликовать" }));

    expect(await screen.findByText("Статья опубликована")).toBeTruthy();
    expect(sent.map((call) => `${call.method} ${call.url}`)).toEqual([
      "POST /articles",
      "POST /questions/q1/handled",
    ]);
  });
});
