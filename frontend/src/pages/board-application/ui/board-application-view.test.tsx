import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardApplicationView } from "./board-application-view";

const fetchMock = vi.fn<typeof fetch>();
let status = "committee";

const application = () => ({
  id: "a1",
  number: "APP-000004",
  status,
  current_step: "review",
  version: 9,
  organization_id: "o1",
  assigned_analyst_id: "u2",
  company_snapshot: { legal_name: "ОсОО «Иссык-Куль Тур»" },
  title: "Гостевой комплекс",
  sector_id: null,
  project_region_id: null,
  description: "Комплекс на 40 номеров.",
  goals: "Туристы круглый год.",
  new_jobs_count: 30,
  planned_start_date: "2027-04-01",
  implementation_months: 18,
  prohibited_flags: null,
  financing_type: "equity",
  total_project_cost: 1_000_000,
  requested_amount: 450_000,
  own_contribution: 550_000,
  other_financing: 0,
  investment_term_months: 60,
  current_annual_revenue: 0,
  projected_annual_revenue: 700_000,
  projected_annual_net_profit: 120_000,
  payback_months: 60,
  exit_strategy: "strategic_sale",
  exit_strategy_note: null,
  submitted_at: "2026-11-20T10:00:00Z",
  decision_due_at: "2027-01-20T10:00:00Z",
  withdrawal_reason: null,
  created_at: "2026-11-20T09:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
});

const decision = {
  application_id: "a1",
  decided_by_id: "u3",
  outcome: "approved",
  rationale: "Проект соответствует стратегии фонда.",
  approved_amount: 450_000,
  approved_share_percent: 45,
  conditions: null,
  created_at: "2026-12-12T10:00:00Z",
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (url.endsWith("/decision")) {
      if (init?.method === "POST") {
        status = "approved";
        return Promise.resolve(Response.json(decision, { status: 201 }));
      }
      return Promise.resolve(Response.json(decision));
    }
    if (url.endsWith("/conclusion")) {
      return Promise.resolve(
        Response.json({
          application_id: "a1",
          author_id: "u2",
          recommendation: "approve",
          summary: "Хороший проект с понятным рынком сбыта и опытной командой управления.",
          strengths: null,
          risks: null,
          conditions: null,
          updated_at: "2026-12-01T10:00:00Z",
        }),
      );
    }
    if (url.endsWith("/fund/conditions")) {
      return Promise.resolve(
        Response.json({
          name: "Default",
          currency: "USD",
          decision_deadline_months: 2,
          parameters: { max_fund_share_percent: 49 },
          conditions: [],
        }),
      );
    }
    if (url.endsWith("/rule-evaluation") || url.includes("/references/")) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    return Promise.resolve(Response.json(application()));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  status = "committee";
  vi.unstubAllGlobals();
});

describe("BoardApplicationView", () => {
  it("approves with a rationale and replaces the form with the result", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <BoardApplicationView applicationId="a1" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText("Рекомендация: Одобрить")).toBeTruthy();
    expect(screen.getByText("ОсОО «Иссык-Куль Тур» · Аналитик назначен")).toBeTruthy();
    expect(await screen.findByText("45% (предел 49%)")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Обоснование"), {
      target: { value: "Проект соответствует стратегии фонда." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Принять решение" }));

    const dialog = await screen.findByRole("alertdialog", { name: "Одобрить: заявка APP-000004?" });
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Подтвердить" }));

    expect(await screen.findByText("Заявка одобрена")).toBeTruthy();
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(call?.[1]?.body).toBe(
      JSON.stringify({
        outcome: "approved",
        rationale: "Проект соответствует стратегии фонда.",
        approved_amount: 450_000,
        approved_share_percent: 45,
      }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Принять решение" })).toBeNull();
    });
    await waitFor(() => {
      expect(screen.queryByText(/Осталось/)).toBeNull();
    });
  });
});
