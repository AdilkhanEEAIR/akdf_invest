import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectDetail } from "@/entities/portfolio-project";
import { ReturnsPanel } from "./returns-panel";

const fetchMock = vi.fn<typeof fetch>();
const sent: [string, unknown][] = [];

const project: ProjectDetail = {
  id: "p1",
  application_id: "a1",
  application_number: null,
  title: "Цех упаковки",
  organization_name: null,
  sector_id: "s1",
  region_id: "r1",
  status: "active",
  invested_amount: 400000,
  fund_share_percent: 40,
  planned_jobs: 20,
  investment_date: "2026-04-01",
  planned_exit_date: "2031-04-01",
  exited_at: null,
  exit_note: null,
  signals: [],
  overdue_obligations: 0,
  breached_obligations: 0,
  released_amount: 100000,
  overdue_reports: 0,
  signal_threshold_percent: 20,
  metrics: [],
};
const returns = {
  basis: "estimate",
  invested: 100000,
  received: 10000,
  expected: 150000,
  moic: 1.6,
  irr_percent: 13.25,
  has_tranches: true,
  cashflows: [
    { id: null, paid_on: "2026-04-10", amount: 100000, kind: "investment", note: "Аванс" },
    { id: "c1", paid_on: "2026-11-01", amount: 10000, kind: "dividend", note: null },
  ],
  plan: null,
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    if (init?.method === "PUT") {
      const url = input instanceof Request ? input.url : input.toString();
      sent.push([url, typeof init.body === "string" ? JSON.parse(init.body) : null]);
    }
    return Promise.resolve(Response.json(returns));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  sent.length = 0;
  vi.unstubAllGlobals();
});

function renderPanel(isAnalyst: boolean) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ReturnsPanel project={project} isAnalyst={isAnalyst} onExit={vi.fn()} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("ReturnsPanel", () => {
  it("marks an estimate and gives the board no buttons", async () => {
    renderPanel(false);

    expect(await screen.findByText("Оценка по плану выхода")).toBeTruthy();
    expect(screen.getByText("1,60")).toBeTruthy();
    expect(screen.getByText("13,25%")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("calculates a schedule and saves the edited plan", async () => {
    renderPanel(true);

    fireEvent.click(await screen.findByRole("button", { name: "Составить план" }));
    const form = within(await screen.findByRole("dialog"));
    fireEvent.change(form.getByLabelText("Сумма, USD"), { target: { value: "300001" } });
    fireEvent.change(form.getByLabelText("Первый год"), { target: { value: "2030" } });
    fireEvent.change(form.getByLabelText("Платежей"), { target: { value: "2" } });
    fireEvent.click(form.getByRole("button", { name: "Рассчитать график" }));
    fireEvent.change(form.getByLabelText("Платёж 1, сумма в USD"), { target: { value: "0" } });
    fireEvent.click(form.getByRole("button", { name: "Сохранить план" }));
    expect(form.getByRole("alert").textContent).toMatch(/^Проверьте платежи/);
    expect(sent).toEqual([]);

    fireEvent.change(form.getByLabelText("Платёж 1, сумма в USD"), {
      target: { value: "120000" },
    });
    fireEvent.click(form.getByRole("button", { name: "Сохранить план" }));

    await waitFor(() => {
      expect(sent).toEqual([
        [
          "/api/v1/portfolio/projects/p1/exit-plan",
          {
            way: "founders_buyback",
            planned_on: "2031-04-01",
            note: null,
            payments: [
              { due_on: "2030-04-01", amount: 120000 },
              { due_on: "2031-04-01", amount: 150001 },
            ],
          },
        ],
      ]);
    });
  });
});
