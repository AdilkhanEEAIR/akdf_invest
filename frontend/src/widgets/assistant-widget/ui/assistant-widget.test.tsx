import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantWidget } from "./assistant-widget";

const fetchMock = vi.fn<typeof fetch>();
const bodies: unknown[] = [];
let failing = false;

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((_input, init) => {
    bodies.push(typeof init?.body === "string" ? JSON.parse(init.body) : null);
    if (failing) {
      return Promise.resolve(
        Response.json(
          { error: { code: "ai.unavailable", message: "Помощник недоступен", request_id: "r" } },
          { status: 503 },
        ),
      );
    }
    return Promise.resolve(
      Response.json({ answer: "Не более 7 лет.", citations: ["term"], in_scope: true }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  bodies.length = 0;
  failing = false;
  vi.unstubAllGlobals();
});

function renderWidget() {
  render(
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
  fireEvent.click(screen.getByRole("button", { name: /Отправить|Повторить/ }));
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

  it("points to the conditions page when the assistant is down", async () => {
    failing = true;
    renderWidget();

    fireEvent.click(screen.getByRole("button", { name: "Задать вопрос" }));
    ask("Какой срок решения?");

    expect(await screen.findByText("Помощник временно недоступен.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Открыть условия фонда" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Повторить" })).toBeTruthy();
  });
});
