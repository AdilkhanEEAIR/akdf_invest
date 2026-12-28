import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiAnalysisPanel } from "./ai-analysis-panel";

const fetchMock = vi.fn<typeof fetch>();
let analyses: unknown[] = [];
const runBodies: unknown[] = [];

const indicator = (value: number | string | null, quote: string | null, verified = true) => ({
  value,
  unit: typeof value === "number" ? "USD" : null,
  quote,
  page: quote ? 1 : null,
  confidence: value === null ? 0 : 0.9,
  verified: value === null ? false : verified,
});

const extraction = {
  kind: "extraction",
  status: "succeeded",
  provider: "gemini",
  model: "gemini-3.8-flash",
  error_code: null,
  updated_at: "2026-12-12T10:00:00Z",
  result: {
    indicators: {
      requested_amount: indicator(520000, "Requested from the fund: 520,000 USD."),
      total_project_cost: indicator(1100000, "Total project cost: 1,100,000 USD.", false),
      sector: indicator("Small hydropower", "small hydropower plant"),
      new_jobs_count: indicator(40, "creates 40 new permanent jobs"),
      implementation_months: indicator(null, null),
      investment_term_months: indicator(60, "The investment term is 60 months"),
      projected_annual_revenue: indicator(500000, "revenue 500,000 USD"),
      payback_months: indicator(72, "payback period is 72 months"),
    },
    conflicts: ["new_jobs_count"],
    chunk_count: 2,
  },
};

const classification = {
  kind: "classification",
  status: "succeeded",
  provider: "groq",
  model: "openai/gpt-oss-20b",
  error_code: null,
  updated_at: "2026-12-12T10:01:00Z",
  result: {
    sector_code: "tourism",
    sector_confidence: 0.7,
    form_sector_code: "tourism",
    matches_form: true,
    signals: [
      {
        category: "gambling",
        quote: "a gaming hall with slot machines",
        confidence: 0.9,
        verified: true,
      },
    ],
  },
};

const summary = {
  kind: "summary",
  status: "failed",
  provider: null,
  model: null,
  error_code: "ai.unavailable",
  updated_at: "2026-12-12T10:02:00Z",
  result: null,
};

const comparison = {
  kind: "comparison",
  status: "running",
  provider: null,
  model: null,
  error_code: null,
  updated_at: "2026-12-12T10:03:00Z",
  result: null,
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (url.endsWith("/ai-analysis/run")) {
      runBodies.push(typeof init?.body === "string" ? JSON.parse(init.body) : null);
      return Promise.resolve(Response.json({ job_ids: ["j1"] }, { status: 202 }));
    }
    if (url.endsWith("/ai-analysis")) {
      return Promise.resolve(Response.json({ items: analyses }));
    }
    return Promise.resolve(
      Response.json({
        items: [
          {
            id: "s1",
            code: "tourism",
            name_ru: "Туризм",
            name_ky: "Туризм",
            name_en: "Tourism",
            is_active: true,
            is_priority: true,
          },
        ],
      }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  runBodies.length = 0;
  analyses = [];
  vi.unstubAllGlobals();
});

function renderPanel(canRun = true) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <AiAnalysisPanel applicationId="a1" canRun={canRun} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function section(name: string): HTMLElement {
  const title = screen.getByText(name, { selector: "[data-slot=panel-title]" });
  const card = title.closest("[data-slot=panel]");
  if (!(card instanceof HTMLElement)) {
    throw new Error(name);
  }
  return card;
}

describe("AiAnalysisPanel", () => {
  it("explains that nothing has run yet", async () => {
    renderPanel();

    expect(await screen.findByText(/Анализ ещё не запускался/)).toBeTruthy();
    expect(screen.getByText(/требуют проверки аналитиком/)).toBeTruthy();
  });

  it("shows indicators with quotes, missing values and doubtful quotes", async () => {
    analyses = [extraction, classification, summary, comparison];
    renderPanel();

    await screen.findByText("Показатели из бизнес-плана", { selector: "[data-slot=panel-title]" });
    const card = within(section("Показатели из бизнес-плана"));
    expect(card.getByText("520 000 USD")).toBeTruthy();
    expect(card.getByText("«Requested from the fund: 520,000 USD.» (стр. 1)")).toBeTruthy();
    expect(card.getByText("Не найдено в документе")).toBeTruthy();
    expect(
      card.getByText("Цитата не найдена на указанной странице, проверьте вручную"),
    ).toBeTruthy();
    expect(card.getByText("Части документа дают разные значения")).toBeTruthy();
    expect(
      card.getByText(/^Сформировано: gemini \/ gemini-3\.8-flash, 12 дек\. 2026 г\./),
    ).toBeTruthy();
  });

  it("presents prohibited activity signals as something to review", async () => {
    analyses = [extraction, classification, summary, comparison];
    renderPanel();

    await screen.findByText("Отрасль и запрещённые направления", {
      selector: "[data-slot=panel-title]",
    });
    const card = within(section("Отрасль и запрещённые направления"));
    expect(await card.findByText("Предполагаемая отрасль: Туризм (уверенность 70%).")).toBeTruthy();
    expect(card.getByText("Азартные игры · требует проверки")).toBeTruthy();
    expect(card.getByText("«a gaming hall with slot machines»")).toBeTruthy();
    expect(within(section("Сверка формы и документов")).getByRole("status").textContent).toBe(
      "Модель обрабатывает документ…",
    );
  });

  it("shows the failure reason and retries one kind", async () => {
    analyses = [extraction, classification, summary, comparison];
    renderPanel();

    await screen.findByText("Резюме и слабые места", { selector: "[data-slot=panel-title]" });
    const card = within(section("Резюме и слабые места"));
    expect(card.getByRole("alert").textContent).toContain(
      "Все провайдеры ИИ недоступны. Повторите позже.",
    );
    fireEvent.click(card.getByRole("button", { name: "Повторить" }));

    await waitFor(() => {
      expect(runBodies).toEqual([{ kinds: ["summary"] }]);
    });
  });

  it("marks an unchecked classification and hides run buttons for viewers", async () => {
    analyses = [
      extraction,
      { ...classification, status: "failed", result: null, error_code: "ai.unavailable" },
    ];
    renderPanel(false);

    await screen.findByText("Отрасль и запрещённые направления", {
      selector: "[data-slot=panel-title]",
    });
    expect(
      within(section("Отрасль и запрещённые направления")).getByText("Не проверено"),
    ).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
