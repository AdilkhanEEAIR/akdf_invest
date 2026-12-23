import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Application } from "@/entities/application";
import { ConclusionEditor } from "./conclusion-form";

const fetchMock = vi.fn<typeof fetch>();
const SUMMARY = "Проект окупается за шесть лет, команда опытная, рынок сбыта подтверждён.";

const application = {
  id: "a1",
  number: "APP-000001",
  status: "in_review",
  current_step: "review",
  version: 4,
  organization_id: "o1",
  title: "Проект",
  sector_id: null,
  project_region_id: null,
  description: null,
  goals: null,
  new_jobs_count: null,
  planned_start_date: null,
  implementation_months: null,
  prohibited_flags: null,
  financing_type: null,
  total_project_cost: null,
  requested_amount: null,
  own_contribution: null,
  other_financing: 0,
  investment_term_months: null,
  current_annual_revenue: null,
  projected_annual_revenue: null,
  projected_annual_net_profit: null,
  payback_months: null,
  exit_strategy: null,
  exit_strategy_note: null,
  submitted_at: null,
  decision_due_at: null,
  withdrawal_reason: null,
  created_at: "2026-12-01T09:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
} satisfies Application;

const saved = {
  application_id: "a1",
  author_id: "u1",
  recommendation: "approve_with_conditions",
  summary: SUMMARY,
  strengths: null,
  risks: null,
  conditions: "Залог оборудования",
  updated_at: "2026-12-02T10:00:00Z",
};

function renderEditor(status: Application["status"], extra: Partial<Application> = {}) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ConclusionEditor application={{ ...application, status, ...extra }} />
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

function respond(voting: boolean) {
  fetchMock.mockImplementation((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (init?.method === "PUT") {
      return Promise.resolve(Response.json(saved));
    }
    if (url.endsWith("/voting")) {
      return Promise.resolve(Response.json({ enabled: voting, rounds: [] }));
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
    return Promise.resolve(Response.json(null));
  });
}

describe("ConclusionEditor", () => {
  it("asks for conditions when approving with conditions and saves", async () => {
    respond(false);
    renderEditor("in_review");

    fireEvent.change(await screen.findByLabelText("Рекомендация"), {
      target: { value: "approve_with_conditions" },
    });
    fireEvent.change(screen.getByLabelText("Вывод"), { target: { value: SUMMARY } });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить заключение" }));
    expect(await screen.findByText("Укажите условия одобрения")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Условия"), { target: { value: "Залог оборудования" } });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить заключение" }));

    expect(await screen.findByText("Заключение сохранено")).toBeTruthy();
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(call?.[1]?.body).toBe(
      JSON.stringify({
        recommendation: "approve_with_conditions",
        summary: SUMMARY,
        strengths: null,
        risks: null,
        conditions: "Залог оборудования",
      }),
    );
  });

  it("shows the conclusion read-only after the committee", async () => {
    fetchMock.mockResolvedValue(Response.json(saved));
    renderEditor("committee");

    expect(await screen.findByText("Рекомендация: Одобрить с условиями")).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Сохранить заключение" })).toBeNull();
    });
  });

  it("asks for a draft decision within the fund share when the board votes", async () => {
    respond(true);
    renderEditor("in_review", { total_project_cost: 1_000_000, requested_amount: 450_000 });

    const amount = await screen.findByLabelText("Сумма, USD");
    expect(await screen.findByText("Доля фонда: 45% (предел 49%)")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Вывод"), { target: { value: SUMMARY } });
    fireEvent.change(amount, { target: { value: "600000" } });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить заключение" }));
    expect(await screen.findByText("Доля фонда превышает предел профиля")).toBeTruthy();
    expect(screen.getByText("Обоснование не короче 20 символов")).toBeTruthy();

    fireEvent.change(amount, { target: { value: "400000" } });
    fireEvent.change(screen.getByLabelText("Обоснование для заявителя"), {
      target: { value: "Проект создаёт рабочие места." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить заключение" }));

    expect(await screen.findByText("Заключение сохранено")).toBeTruthy();
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
    const body = call?.[1]?.body;
    expect(typeof body === "string" ? JSON.parse(body) : null).toMatchObject({
      proposed_amount: 400_000,
      proposed_share_percent: 40,
      proposed_rationale: "Проект создаёт рабочие места.",
    });
  });
});
