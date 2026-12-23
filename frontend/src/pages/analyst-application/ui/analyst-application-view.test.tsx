import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalystApplicationView } from "./analyst-application-view";

const replace = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
let search = "";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/applications/a1",
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace, prefetch: vi.fn() }),
}));

const application = {
  id: "a1",
  number: "APP-000001",
  status: "in_review",
  current_step: "review",
  version: 4,
  organization_id: "o1",
  assigned_analyst_id: null,
  company_snapshot: { legal_name: "ОсОО «Ала-Тоо Агро»", inn: "01234567890123" },
  title: "Переработка плодов",
  sector_id: null,
  project_region_id: null,
  description: "Цех по переработке плодов и ягод.",
  goals: "Экспорт продукции.",
  new_jobs_count: 40,
  planned_start_date: "2027-03-01",
  implementation_months: 24,
  prohibited_flags: null,
  financing_type: "equity",
  total_project_cost: 1_000_000,
  requested_amount: 400_000,
  own_contribution: 600_000,
  other_financing: 0,
  investment_term_months: 60,
  current_annual_revenue: 300_000,
  projected_annual_revenue: 900_000,
  projected_annual_net_profit: 150_000,
  payback_months: 48,
  exit_strategy: "founders_buyback",
  exit_strategy_note: null,
  submitted_at: "2026-12-01T10:00:00Z",
  decision_due_at: "2027-02-01T10:00:00Z",
  withdrawal_reason: null,
  created_at: "2026-12-01T09:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
};

const evaluation = {
  overall: "eligible",
  fund_profile_version: 1,
  created_at: "2026-12-01T10:00:00Z",
  results: [
    {
      code: "R-003",
      status: "pass",
      severity: "blocking",
      actual: 40,
      threshold: 49,
      unit: "percent",
      explanation: "Доля фонда 40% не превышает предел 49%",
    },
  ],
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (url.endsWith("/assign")) {
      return Promise.resolve(
        Response.json({ ...application, assigned_analyst_id: "u-me", version: 5 }),
      );
    }
    if (url.endsWith("/rule-evaluation")) {
      return Promise.resolve(
        Response.json(
          init?.method === "POST" ? { ...evaluation, overall: "not_eligible" } : evaluation,
        ),
      );
    }
    if (url.endsWith("/auth/me")) {
      return Promise.resolve(
        Response.json({
          user: {
            id: "u-me",
            email: "analyst@example.test",
            full_name: "Аналитик",
            role: "analyst",
            organization_id: null,
            locale: "ru",
            is_active: true,
          },
        }),
      );
    }
    if (url.endsWith("/comments")) {
      return Promise.resolve(
        Response.json(
          init?.method === "POST"
            ? {
                id: "c2",
                author_id: "u-me",
                author_name: "Аналитик",
                body: "Новый",
                created_at: "2026-12-02T10:00:00Z",
              }
            : {
                items: [
                  {
                    id: "c1",
                    author_id: "u-me",
                    author_name: "Аналитик",
                    body: "Проверить договоры",
                    created_at: "2026-12-02T09:00:00Z",
                  },
                ],
              },
        ),
      );
    }
    if (
      url.includes("/references/") ||
      url.endsWith("/history") ||
      url.endsWith("/info-requests")
    ) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    return Promise.resolve(Response.json(application));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
  search = "";
  vi.unstubAllGlobals();
});

function renderView() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <AnalystApplicationView applicationId="a1" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("AnalystApplicationView", () => {
  it("shows the header and the summary and keeps the tab in the address", async () => {
    renderView();

    expect(await screen.findByRole("heading", { name: "Переработка плодов" })).toBeTruthy();
    const crumbs = screen.getByRole("navigation", { name: "Путь к странице" });
    expect(within(crumbs).getByRole("link", { name: "Доска заявок" }).getAttribute("href")).toBe(
      "/ru/analyst/pipeline",
    );
    expect(within(crumbs).getByText("APP-000001").getAttribute("aria-current")).toBe("page");
    expect(screen.getByText("ОсОО «Ала-Тоо Агро»")).toBeTruthy();
    expect(screen.getByText("Аналитик не назначен")).toBeTruthy();
    expect(screen.getByText("Цех по переработке плодов и ягод.")).toBeTruthy();
    expect(screen.getByText("40%")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Проверка по правилам" }));

    expect(replace).toHaveBeenCalledWith("/ru/analyst/applications/a1?tab=rules");
  });

  it("opens the tab from the address and reruns the check", async () => {
    search = "tab=rules";
    renderView();

    expect(await screen.findByText("Доля фонда 40% не превышает предел 49%")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Перезапустить проверку" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Проверить" }),
    );

    expect(await screen.findByText("Проект не подходит под условия фонда")).toBeTruthy();
  });

  it("takes the application into work", async () => {
    renderView();

    fireEvent.click(await screen.findByRole("button", { name: "Взять в работу" }));

    await waitFor(() => {
      expect(screen.getByText("Назначена вам")).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: "Взять в работу" })).toBeNull();
  });

  it("shows internal comments and adds a new one", async () => {
    search = "tab=comments";
    renderView();

    expect(await screen.findByText("Проверить договоры")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Внутренний комментарий, заявитель его не видит"), {
      target: { value: "Новый" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Добавить комментарий" }));

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) => urlOf(input).endsWith("/comments") && init?.method === "POST",
        ),
      ).toBe(true);
    });
    expect(screen.getByRole("button", { name: "Запросить уточнение" })).toBeTruthy();
  });
});
