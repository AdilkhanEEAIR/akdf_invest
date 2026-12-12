import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminAiView } from "./admin-ai-view";

const fetchMock = vi.fn<typeof fetch>();
const urls: string[] = [];

const provider = (name: string, overrides: Record<string, unknown>) => ({
  provider: name,
  model: `${name}-model`,
  enabled: true,
  has_key: true,
  limits: {
    requests_per_minute: 30,
    requests_per_day: 1000,
    tokens_per_minute: 8000,
    tokens_per_day: null,
    usage_group: null,
  },
  usage: { minute: { requests: 2, tokens: 900 }, day: { requests: 10, tokens: 4000 } },
  cooldown_until: null,
  last_error: null,
  ...overrides,
});

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) => {
    const url = urlOf(input);
    urls.push(url);
    if (url.includes("/admin/ai/providers")) {
      return Promise.resolve(
        Response.json({
          mode: "live",
          items: [
            provider("groq", {}),
            provider("gemini", {
              cooldown_until: "2099-01-01T00:00:00Z",
              last_error: "HTTP 429: rate limited",
            }),
            provider("mistral", { enabled: false, has_key: false }),
          ],
        }),
      );
    }
    return Promise.resolve(
      Response.json({
        items: [
          {
            id: "c1",
            created_at: "2026-12-13T09:00:00Z",
            request_id: null,
            application_id: null,
            task: "extraction",
            provider: "gemini",
            model: "gemini-model",
            outcome: "rate_limited",
            attempt: 1,
            chain_position: 1,
            prompt_tokens: null,
            completion_tokens: null,
            duration_ms: 120,
            error_message: "rate limited",
          },
        ],
        page: 1,
        page_size: 20,
        total: 1,
      }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  urls.length = 0;
  vi.unstubAllGlobals();
});

describe("AdminAiView", () => {
  it("shows provider states, usage against limits and the call log", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <AdminAiView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText("Режим шлюза: live")).toBeTruthy();
    const table = within(screen.getByRole("table", { name: "ИИ-провайдеры" }));
    const groq = within(table.getByText("groq").closest("tr") ?? document.body);
    expect(groq.getByText("Готов")).toBeTruthy();
    expect(groq.getByText("запросы 2 / 30")).toBeTruthy();
    expect(groq.getByText("токены 4000")).toBeTruthy();
    const gemini = within(table.getByText("gemini").closest("tr") ?? document.body);
    expect(gemini.getByText("Пауза")).toBeTruthy();
    expect(gemini.getByText("HTTP 429: rate limited")).toBeTruthy();
    expect(screen.getByText("Выключен")).toBeTruthy();
    expect(await screen.findByText("звено 1, попытка 1")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Все исходы"), { target: { value: "rate_limited" } });

    await waitFor(() => {
      expect(urls.some((url) => url.includes("outcome=rate_limited"))).toBe(true);
    });
  });
});
