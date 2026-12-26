import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectQuestions } from "./project-questions";

const fetchMock = vi.fn<typeof fetch>();
let list: { items: Record<string, unknown>[]; has_text: boolean };
let reply: () => Response;

const page = { document_id: "d1", document_name: "Бизнес-план.pdf", page: 7 };

function answer(id: string, changes: Record<string, unknown> = {}) {
  return {
    id,
    question: `Вопрос ${id}`,
    author_name: "Айбек Аналитиков",
    created_at: "2026-12-27T05:00:00Z",
    statements: [
      { ...page, text: "Мощность 1 200 комплектов.", quote: "1 200 комплектов", is_current: true },
    ],
    viewed: [page, { ...page, page: 2 }],
    unread: [],
    hidden: 0,
    ...changes,
  };
}

function renderPanel() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ProjectQuestions applicationId="a1" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function field() {
  return screen.getByLabelText<HTMLInputElement>("Ваш вопрос");
}

async function ask(text: string) {
  fireEvent.change(await screen.findByLabelText("Ваш вопрос"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Спросить" }));
}

beforeEach(() => {
  list = { items: [], has_text: true };
  reply = () => Response.json(answer("new"), { status: 201 });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((_, init) =>
    Promise.resolve(init?.method === "POST" ? reply() : Response.json(list)),
  );
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("ProjectQuestions", () => {
  it("shows the answer with a quote and a link to the page", async () => {
    renderPanel();
    await ask("Какая мощность?");

    const link = await screen.findByRole("link", { name: /Бизнес-план\.pdf, стр\. 7/ });
    expect(link.getAttribute("href")).toBe("/api/v1/documents/d1/download?inline=true#page=7");
    expect(screen.getByText("Мощность 1 200 комплектов.")).toBeTruthy();
    expect(field().value).toBe("");
    const sent = fetchMock.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body;
    expect(sent).toBe(JSON.stringify({ question: "Какая мощность?" }));
  });

  it("fills the field from an example", async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: "Какие риски названы в плане?" }));

    expect(field().value).toBe("Какие риски названы в плане?");
  });

  it("explains when nothing was found, hidden or replaced", async () => {
    list.items = [
      answer("1", { statements: [], unread: ["Устав.pdf"] }),
      answer("2", { statements: [], hidden: 2 }),
      answer("3", { statements: [{ ...page, text: null, quote: "цитата", is_current: false }] }),
    ];
    renderPanel();

    expect(await screen.findByText("В документах этого не нашлось.")).toBeTruthy();
    expect(screen.getAllByText("Просмотрено: Бизнес-план.pdf, стр. 2, 7.")).toHaveLength(2);
    expect(screen.getByText("Не прочитаны: Устав.pdf.")).toBeTruthy();
    expect(screen.getByText(/ответ без настоящей цитаты/)).toBeTruthy();
    expect(screen.getByText(/документ заменён/)).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("keeps the question when the AI is unavailable", async () => {
    reply = () =>
      Response.json(
        { error: { code: "ai.unavailable", message: "нет", details: [] } },
        { status: 503 },
      );
    renderPanel();
    await ask("Какая мощность?");

    expect(await screen.findByText(/ИИ сейчас недоступен/)).toBeTruthy();
    expect(field().value).toBe("Какая мощность?");
    expect(screen.getByRole("button", { name: "Повторить" }).hasAttribute("disabled")).toBe(false);
  });

  it("does not send an empty question", async () => {
    renderPanel();
    await ask(" ");

    expect(screen.getByText("Напишите вопрос, хотя бы 3 символа.")).toBeTruthy();
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  it("offers older questions and tells when there is nothing to read", async () => {
    list.items = ["1", "2", "3", "4"].map((id) => answer(id));
    renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: "Показать все (4)" }));
    expect(screen.getByText("Вопрос 4")).toBeTruthy();
  });

  it("replaces the field with a line when no document has text", async () => {
    list.has_text = false;
    renderPanel();

    expect(await screen.findByText(/нет документов с текстом/)).toBeTruthy();
    expect(screen.queryByLabelText("Ваш вопрос")).toBeNull();
  });
});
