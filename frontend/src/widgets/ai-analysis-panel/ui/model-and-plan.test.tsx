import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { planSectionCodes } from "@/entities/ai-analysis";
import { AiAnalysisPanel } from "./ai-analysis-panel";

const fetchMock = vi.fn<typeof fetch>();
let analyses: unknown[] = [];
let filename = "model.xlsx";
let check: unknown = null;
const runBodies: unknown[] = [];

const flow = (irr: number | null, payback: number | null, total: number, reason?: string) => ({
  irr_percent: irr,
  irr_reason: reason ?? null,
  payback_months: payback,
  total,
});

const row = (name: string, range: string | null, problem: string | null = null) => ({
  name,
  problem,
  sheet: range ? "Модель" : null,
  range,
  multiplier: range ? 1000 : null,
  values: [],
});

const modelResult = {
  document_id: "d1",
  truncated: false,
  step: "year",
  periods: "consecutive",
  rows: [
    row("revenue", "B2:E2"),
    row("operating_costs", null, "not_found"),
    row("capital_costs", "B4:E4"),
    row("net_profit", "B5:E5"),
    row("net_cash_flow", "B6:E6"),
  ],
  flow_source: "row",
  problem: null,
  base: flow(6.42, 41, 180000),
  scenarios: [
    { code: "revenue_down", result: flow(null, null, -20000, "no_sign_change") },
    { code: "costs_up", result: null },
    { code: "late_launch", result: flow(5.1, 47, 180000) },
  ],
  minimum_irr_percent: 8,
  below_minimum: true,
  tolerance_percent: 5,
  form: [
    {
      field: "projected_annual_revenue",
      form_value: 100000,
      model_value: 80000,
      status: "mismatch",
      deviation_percent: -20,
    },
    {
      field: "projected_annual_net_profit",
      form_value: 30000,
      model_value: 30000,
      status: "match",
      deviation_percent: 0,
    },
  ],
};

const analysis = (kind: string, result: unknown, error: string | null = null) => ({
  kind,
  status: error ? "failed" : "succeeded",
  provider: error ? null : "groq",
  model: error ? null : "openai/gpt-oss-120b",
  error_code: error,
  updated_at: "2026-12-23T10:00:00Z",
  result,
});

function documentItems() {
  return {
    ready: { accepted: 0, required: 1 },
    items: [
      {
        id: "i1",
        status: "received",
        note: null,
        reviewed_at: null,
        requirement: {
          code: "financial_model",
          group_code: "business_plan",
          name: "Финансовая модель",
          hint: null,
          required_for: "submission",
          extensions: ["pdf", "xlsx"],
          kind: "financial_model",
        },
        versions: [
          {
            id: "d1",
            application_id: "a1",
            kind: "financial_model",
            original_filename: filename,
            mime_type: "application/octet-stream",
            size_bytes: 100,
            text_status: "not_applicable",
            text_error: null,
            page_count: null,
            created_at: "2026-12-23T09:00:00Z",
            item_id: "i1",
            version_no: 1,
            check,
          },
        ],
      },
    ],
  };
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.endsWith("/ai-analysis/run")) {
      runBodies.push(typeof init?.body === "string" ? JSON.parse(init.body) : null);
      return Promise.resolve(Response.json({ job_ids: ["j1"] }, { status: 202 }));
    }
    if (url.endsWith("/ai-analysis")) {
      return Promise.resolve(Response.json({ items: analyses }));
    }
    if (url.endsWith("/document-items")) {
      return Promise.resolve(Response.json(documentItems()));
    }
    return Promise.resolve(Response.json({ items: [] }));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  runBodies.length = 0;
  analyses = [];
  filename = "model.xlsx";
  check = null;
  vi.unstubAllGlobals();
});

async function openSection(name: string) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <AiAnalysisPanel applicationId="a1" canRun />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  const card = (await screen.findByText(name, { selector: "[data-slot=panel-title]" })).closest(
    "[data-slot=panel]",
  );
  if (!(card instanceof HTMLElement)) {
    throw new Error(name);
  }
  return within(card);
}

function cells(table: HTMLElement): string[] {
  return within(table)
    .getAllByRole("row")
    .slice(1)
    .map((line) => line.textContent);
}

describe("the financial model section", () => {
  it("shows indicators, stress cases, sources and differences with the form", async () => {
    analyses = [analysis("financial_model", modelResult)];
    const card = await openSection("Финансовая модель");

    expect(card.getByText("Ниже порога 8%")).toBeTruthy();
    expect(card.getByText(/Посчитано по файлу заявителя, проверьте исходник/)).toBeTruthy();
    expect(
      cells(card.getByRole("table", { name: "Базовый расчёт и стресс-сценарии" })).map((text) =>
        text.replaceAll(/\s/g, " "),
      ),
    ).toEqual([
      "Как в файле6,4%41 мес.180 000",
      "Выручка меньше на 20%не определённе окупается за срок модели-20 000",
      "Затраты больше на 15%не посчитано: строка не найдена",
      "Запуск на 6 месяцев позже5,1%47 мес.180 000",
    ]);
    const sources = cells(card.getByRole("table", { name: "Откуда взяты числа" }));
    expect(sources[0]?.replaceAll(/\s/g, " ")).toBe(
      "ВыручкаМодель!B2:E2Умножено на 1 000Прочитана",
    );
    expect(sources[1]).toBe("Операционные затраты—Строка не найдена");
    expect(cells(card.getByRole("table", { name: "Модель и форма заявки" }))[0]).toContain(
      "РасходитсяОтклонение -20%",
    );
  });

  it("explains why the rate is not defined or nothing was counted", async () => {
    analyses = [
      analysis("financial_model", {
        ...modelResult,
        base: flow(null, null, 10, "several_rates"),
        below_minimum: null,
      }),
    ];
    const card = await openSection("Финансовая модель");

    expect(card.getByText("подходят несколько ставок, единственной нет")).toBeTruthy();
    expect(card.queryByText(/порога 8%/)).toBeNull();
  });

  it("names the reason when the cash flow could not be built", async () => {
    analyses = [
      analysis("financial_model", {
        ...modelResult,
        base: null,
        scenarios: [],
        below_minimum: null,
        flow_source: null,
        problem: "rows_missing",
      }),
    ];
    const card = await openSection("Финансовая модель");

    expect(card.getByText(/в файле не нашлось строк для денежного потока/)).toBeTruthy();
    expect(card.queryByRole("table", { name: "Базовый расчёт и стресс-сценарии" })).toBeNull();
  });

  it("keeps file remarks next to a failed count and lets the analyst retry", async () => {
    check = {
      status: "done",
      checked_at: "2026-12-23T09:01:00Z",
      findings: [
        { code: "no_cached_values", details: { count: 12, total: null, places: [] } },
        { code: "hidden_sheets", details: { count: 1, total: null, places: ["Черновик"] } },
      ],
    };
    analyses = [analysis("financial_model", null, "ai.file_without_values")];
    const card = await openSection("Финансовая модель");

    expect(card.getByRole("alert").textContent).toContain("нет сохранённых значений формул");
    const remarks = await card.findByRole("list", { name: "Проверка файла" });
    expect(remarks.textContent).toContain("Формулы без сохранённых значений: 12.");
    expect(remarks.textContent).toContain("Где: Черновик");
    fireEvent.click(card.getByRole("button", { name: "Повторить" }));
    await waitFor(() => {
      expect(runBodies).toEqual([{ kinds: ["financial_model"] }]);
    });
  });

  it("says that a model in PDF cannot be counted", async () => {
    filename = "model.pdf";
    analyses = [analysis("completeness", null, "ai.unavailable")];
    const card = await openSection("Финансовая модель");

    expect(await card.findByText(/Модели в формате XLSX нет/)).toBeTruthy();
  });
});

describe("the business plan section", () => {
  it("counts covered sections and separates doubt from absence", async () => {
    const special: Record<string, object> = {
      market: { status: "partial", quote: "The market grows", page: 2, lacks: "Нет объёма рынка." },
      risks: { status: "missing", quote: null, page: null },
      staff: { status: "unverified", quote: "Invented", page: 1 },
      cost: { status: "unverified", quote: null, page: null },
    };
    analyses = [
      analysis("completeness", {
        sections: planSectionCodes.map((code) => ({
          code,
          status: "present",
          quote: "Quote",
          page: 1,
          lacks: null,
          ...special[code],
        })),
        counts: { present: 8, partial: 1, missing: 1, unverified: 2 },
        chunk_count: 1,
      }),
    ];
    const card = await openSection("Полнота бизнес-плана");

    expect(card.getByText("8 из 12 разделов раскрыты")).toBeTruthy();
    expect(card.getByText("Неполно: 1, нет: 1, не проверено: 2")).toBeTruthy();
    const lines = cells(card.getByRole("table", { name: "Разделы бизнес-плана" }));
    expect(lines[3]).toBe(
      "Анализ рынкаНеполноThe market grows (стр. 2)Не хватает: Нет объёма рынка.",
    );
    expect(lines[7]).toBe("СебестоимостьНе провереноМодель ИИ не дала ответа по разделу");
    expect(lines[8]).toContain("Цитата не найдена на указанной странице");
    expect(lines[11]).toBe("РискиНет—");
  });
});
