import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openAssistant } from "@/features/assistant-chat";
import { AssistantWidget } from "./assistant-widget";

const fetchMock = vi.fn<typeof fetch>();
const bodies: unknown[] = [];
let failing = false;
let gate: Promise<void> = Promise.resolve();
const uploads: string[] = [];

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
  uploads.length = 0;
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
});
