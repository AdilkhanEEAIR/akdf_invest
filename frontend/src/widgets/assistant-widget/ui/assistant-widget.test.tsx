import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantWidget } from "./assistant-widget";

const fetchMock = vi.fn<typeof fetch>();
const bodies: unknown[] = [];
let failing = false;
let gate: Promise<void> = Promise.resolve();
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((_input, init) => {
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
        : Response.json({ answer: "Не более 7 лет.", citations: ["term"], in_scope: true }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  bodies.length = 0;
  failing = false;
  gate = Promise.resolve();
  vi.unstubAllGlobals();
});

function renderWidget() {
  return render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
      >
        <AssistantWidget />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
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
});
