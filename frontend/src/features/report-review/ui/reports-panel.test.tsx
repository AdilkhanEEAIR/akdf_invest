import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectDetail } from "@/entities/portfolio-project";
import { ReportsPanel } from "./reports-panel";

const fetchMock = vi.fn<typeof fetch>();
const sent: [string, unknown][] = [];

const project: ProjectDetail = {
  id: "p1",
  application_id: "a1",
  application_number: "APP-000001",
  title: "Цех упаковки",
  organization_name: "ОсОО «Пак»",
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
  released_amount: 0,
  overdue_reports: 0,
  signal_threshold_percent: 20,
  metrics: [
    {
      period: "2026-Q3",
      metric: "revenue",
      plan_value: 150000,
      fact_value: null,
      updated_at: "2026-10-01T00:00:00Z",
    },
  ],
};
const report = {
  id: "r2",
  project_id: "p1",
  period: "2026-Q3",
  due_on: "2026-10-30",
  status: "submitted",
  overdue: false,
  revenue: 120000,
  net_profit: -4000,
  jobs: 14,
  comment: null,
  note: null,
  file: null,
  submitted_on: "2026-10-12",
  checked_on: null,
  checked_by: null,
};
const accepted = { ...report, id: "r1", period: "2026-Q2", status: "accepted", revenue: 80000 };

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    if (init?.method === "POST") {
      const url = input instanceof Request ? input.url : input.toString();
      sent.push([url, typeof init.body === "string" ? JSON.parse(init.body) : null]);
      return Promise.resolve(Response.json({ ...report, status: "returned" }));
    }
    return Promise.resolve(Response.json({ items: [report, accepted] }));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  sent.length = 0;
  vi.unstubAllGlobals();
});

describe("ReportsPanel", () => {
  it("compares the report with the plan and returns it with a note", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <ReportsPanel project={project} canManage />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const table = within(await screen.findByRole("table"));
    const cells = table.getByRole("row", { name: /^Выручка/ }).querySelectorAll("td");
    expect([...cells].map((cell) => cell.textContent.replace(/\s/g, " "))).toEqual([
      "120 000 $",
      "150 000 $",
      "80 000 $",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Вернуть" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    const confirm = dialog.getByRole("button", { name: "Вернуть" });
    expect(confirm).toHaveProperty("disabled", true);
    fireEvent.change(dialog.getByLabelText("Что исправить"), { target: { value: "Без НДС" } });
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(sent).toEqual([
        ["/api/v1/portfolio/reports/r2/review", { accept: false, note: "Без НДС" }],
      ]);
    });
  });
});
