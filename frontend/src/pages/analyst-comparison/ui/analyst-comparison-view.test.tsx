import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalystComparisonView } from "./analyst-comparison-view";

const fetchMock = vi.fn<typeof fetch>();
let comparison: unknown = null;

const row = (overrides: Record<string, unknown>) => ({
  form_value: null,
  document_value: null,
  unit: "USD",
  status: "match",
  deviation_percent: null,
  quote: null,
  page: null,
  verified: false,
  explanation: null,
  ...overrides,
});

const ready = {
  status: "succeeded",
  tolerance_percent: 5,
  explanations_available: true,
  error_code: null,
  rows: [
    row({
      field: "requested_amount",
      form_value: 450000,
      document_value: 520000,
      status: "mismatch",
      deviation_percent: 15.6,
      quote: "Requested from the fund: 520,000 USD.",
      page: 1,
      verified: true,
      explanation: "В форме запрошено 450 000 USD, в бизнес-плане 520 000 USD.",
    }),
    row({
      field: "total_project_cost",
      form_value: 1000000,
      document_value: 1040000,
      deviation_percent: 4,
      quote: "Total project cost: 1,040,000 USD.",
      page: 2,
      verified: true,
    }),
    row({ field: "implementation_months", form_value: 24, status: "missing_in_document" }),
    row({
      field: "sector",
      form_value: "energy",
      document_value: "Small hydropower",
      status: "not_comparable",
      quote: "small hydropower plant",
      page: 1,
      verified: true,
    }),
  ],
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/applications/a1/compare",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) => {
    const url = urlOf(input);
    if (url.endsWith("/comparison")) {
      return Promise.resolve(Response.json(comparison));
    }
    if (url.includes("/references/")) {
      return Promise.resolve(
        Response.json({
          items: [
            {
              id: "s1",
              code: "energy",
              name_ru: "Энергетика",
              name_ky: "Энергетика",
              name_en: "Energy",
              is_active: true,
              is_priority: true,
            },
          ],
        }),
      );
    }
    return Promise.resolve(Response.json({ detail: "not used" }, { status: 404 }));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function renderView() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <AnalystComparisonView applicationId="a1" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("AnalystComparisonView", () => {
  it("highlights discrepancies with their explanation and quote", async () => {
    comparison = ready;
    renderView();

    expect(await screen.findByText("Расходятся 1 из 4 показателей, допуск 5%")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Только расхождения" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "Показатель",
      "В форме",
      "В документах",
      "Отклонение",
      "Объяснение",
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Все" }));
    const [, mismatch, match, missing, sector] = screen.getAllByRole("row");
    const differing = within(mismatch ?? document.body);
    expect(mismatch?.getAttribute("data-status")).toBe("mismatch");
    expect(differing.getByText(/^450.000.\$$/)).toBeTruthy();
    expect(differing.getByText(/^520.000.\$$/)).toBeTruthy();
    expect(differing.getByText("Расходится")).toBeTruthy();
    expect(differing.getByText("Отклонение +15,6%")).toBeTruthy();
    expect(
      differing.getByText("В форме запрошено 450 000 USD, в бизнес-плане 520 000 USD."),
    ).toBeTruthy();
    expect(differing.getByText("Requested from the fund: 520,000 USD.")).toBeTruthy();
    expect(match?.getAttribute("data-status")).toBe("match");
    expect(within(match ?? document.body).getByText("Совпадает")).toBeTruthy();
    expect(within(missing ?? document.body).getByText("Нет в документе")).toBeTruthy();
    expect(await within(sector ?? document.body).findByText("Энергетика")).toBeTruthy();
  });

  it("shows every row at once when nothing differs", async () => {
    comparison = { ...ready, rows: ready.rows.slice(1) };
    renderView();

    expect(await screen.findByText("Расхождений нет, допуск 5%")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Только расхождения" })).toBeNull();
    expect(screen.getAllByRole("row")).toHaveLength(4);
  });

  it("says when the explanation could not be produced", async () => {
    comparison = {
      ...ready,
      explanations_available: false,
      rows: [{ ...ready.rows[0], explanation: null }],
    };
    renderView();

    expect(await screen.findByText("Объяснение недоступно")).toBeTruthy();
  });

  it("explains an empty comparison and offers to start the analysis", async () => {
    comparison = {
      status: "not_started",
      rows: [],
      tolerance_percent: null,
      explanations_available: null,
      error_code: null,
    };
    renderView();

    expect(await screen.findByText(/Сравнивать пока нечего/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Перезапустить анализ" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Открыть ИИ-анализ" }).getAttribute("href")).toBe(
      "/ru/analyst/applications/a1?tab=ai",
    );
  });
});
