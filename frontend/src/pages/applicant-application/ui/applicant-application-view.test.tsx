import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicantApplicationView } from "./applicant-application-view";

const fetchMock = vi.fn<typeof fetch>();

function application(overrides: Record<string, unknown> = {}) {
  return {
    id: "a1",
    number: "APP-000001",
    status: "in_review",
    current_step: "review",
    version: 9,
    organization_id: "o1",
    title: "Малая ГЭС",
    sector_id: "s-energy",
    project_region_id: "r1",
    description: null,
    goals: null,
    new_jobs_count: 25,
    planned_start_date: "2027-06-01",
    implementation_months: 30,
    prohibited_flags: null,
    financing_type: "equity",
    total_project_cost: 2_000_000,
    requested_amount: 800_000,
    own_contribution: 1_200_000,
    other_financing: 0,
    investment_term_months: 60,
    current_annual_revenue: 0,
    projected_annual_revenue: 500_000,
    projected_annual_net_profit: 120_000,
    payback_months: 72,
    exit_strategy: "strategic_sale",
    exit_strategy_note: null,
    submitted_at: "2026-12-12T10:00:00Z",
    decision_due_at: "2027-02-12T10:00:00Z",
    withdrawal_reason: null,
    created_at: "2026-12-12T09:00:00Z",
    updated_at: "2026-12-12T10:00:00Z",
    ...overrides,
  };
}

const history = {
  items: [
    {
      transition_code: "T01",
      from_status: "draft",
      to_status: "submitted",
      actor_role: "applicant",
      comment: null,
      created_at: "2026-12-12T10:00:00Z",
    },
    {
      transition_code: "T03",
      from_status: "prescreening",
      to_status: "in_review",
      actor_role: "system",
      comment: null,
      created_at: "2026-12-12T10:00:01Z",
    },
  ],
};

const evaluation = {
  overall: "eligible",
  fund_profile_version: 1,
  created_at: "2026-12-12T10:00:01Z",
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

const sectors = {
  items: [
    {
      id: "s-energy",
      code: "energy",
      name_ru: "Энергетика",
      name_ky: "Энергетика",
      name_en: "Energy",
      is_active: true,
      is_priority: true,
    },
  ],
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function serve(current: Record<string, unknown>, withdrawn?: Record<string, unknown>) {
  fetchMock.mockImplementation((input) => {
    const url = urlOf(input);
    if (url.endsWith("/withdraw") && withdrawn) {
      return Promise.resolve(Response.json(withdrawn));
    }
    if (url.endsWith("/history")) {
      return Promise.resolve(Response.json(history));
    }
    if (url.endsWith("/rule-evaluation")) {
      return Promise.resolve(
        current.status === "draft"
          ? Response.json(
              { error: { code: "resource.not_found", message: "not found", details: [] } },
              { status: 404 },
            )
          : Response.json(evaluation),
      );
    }
    if (url.includes("/references/sectors")) {
      return Promise.resolve(Response.json(sectors));
    }
    return Promise.resolve(Response.json(current));
  });
}

function renderView() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ApplicantApplicationView applicationId="a1" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("ApplicantApplicationView", () => {
  it("shows the status timeline, the key data and the rule result", async () => {
    serve(application());
    renderView();

    expect(await screen.findByRole("heading", { name: "Малая ГЭС" })).toBeTruthy();
    expect(await screen.findByText("Лента статусов")).toBeTruthy();
    expect(await screen.findByText("Заявитель")).toBeTruthy();
    expect(screen.getAllByText("Система")).toHaveLength(1);
    expect(await screen.findByText("Выполнено 1 из 1")).toBeTruthy();
    expect(screen.queryByText("Доля фонда 40% не превышает предел 49%")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Показать правила" }));
    expect(screen.getByText("Доля фонда 40% не превышает предел 49%")).toBeTruthy();
    const now = screen.getByRole("region", { name: "Сейчас" });
    expect(within(now).getByText("Делать ничего не нужно, заявку изучает аналитик")).toBeTruthy();
    expect(within(now).getByText("Решение до 12 февраля 2027 г.")).toBeTruthy();
    expect(screen.getByText("Решение до 12 февр. 2027 г.")).toBeTruthy();
    expect(screen.getByText("доля фонда").nextElementSibling?.textContent).toBe("40%");
    expect(screen.getByText("свой вклад").nextElementSibling?.textContent).toBe("60%");
    expect(await screen.findByText("Энергетика")).toBeTruthy();
  });

  it("withdraws the application with a reason", async () => {
    serve(
      application(),
      application({ status: "withdrawn", withdrawal_reason: "Нашли другого инвестора" }),
    );
    renderView();

    fireEvent.click(await screen.findByRole("button", { name: "Отозвать заявку" }));
    fireEvent.change(screen.getByLabelText("Причина отзыва, если хотите указать"), {
      target: { value: "Нашли другого инвестора" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Отозвать" }));

    expect(await screen.findByText("Причина отзыва: Нашли другого инвестора")).toBeTruthy();
    expect(screen.getAllByText("Отозвана").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Отозвать заявку" })).toBeNull();
    const call = fetchMock.mock.calls.find(([input]) => urlOf(input).endsWith("/withdraw"));
    expect(call?.[1]?.body).toBe(JSON.stringify({ reason: "Нашли другого инвестора" }));
  });

  it("sends a draft back to the wizard", async () => {
    serve(application({ status: "draft", number: null, submitted_at: null }));
    renderView();

    const link = await screen.findByRole("link", { name: "Продолжить заполнение" });
    expect(link.getAttribute("href")).toBe("/ru/applicant/applications/a1/edit");
    await waitFor(() => {
      expect(screen.queryByText("Результат проверки")).toBeNull();
    });
    expect(screen.queryByText("Лента статусов")).toBeNull();
    expect(screen.getByText("Файлы появятся после заполнения черновика.")).toBeTruthy();
  });
});
