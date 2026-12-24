import messages from "@messages/ru.json";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import type { Overview } from "@/entities/overview";
import { ManagementOverview } from "./management-overview";

const base: Overview = {
  date_from: "2026-01-01",
  date_to: "2026-12-31",
  submitted: 11,
  approved_of_submitted: 2,
  requested_amount: 4_000_000,
  overdue: [{ code: "concept", title: "Концепция", count: 2 }],
  funnel: [
    { code: "screening", title: "Первичный отбор", count: 9 },
    { code: "committee", title: "Комитет", count: 0 },
  ],
  durations: [
    { code: "screening", title: "Первичный отбор", norm_days: 5, average_days: 7.5, finished: 4 },
    { code: "committee", title: "Комитет", norm_days: 5, average_days: null, finished: 0 },
  ],
  decisions: { approved: 3, rejected: 1 },
  rejection_reasons: [{ code: "weak_market", title: "Слабый рынок", votes: 2 }],
  regions: [{ id: "r1", title: "Ош", count: 6, requested_amount: 1_000_000 }],
  sectors: [{ id: null, title: null, count: 1, requested_amount: 0 }],
  workload: [
    { analyst_id: "u1", name: "Айбек", in_work: 3, overdue: 1 },
    { analyst_id: null, name: null, in_work: 1, overdue: 0 },
  ],
};

function renderOverview(patch: Partial<Overview> = {}) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <ManagementOverview data={{ ...base, ...patch }} listHref="/board/applications" />
    </NextIntlClientProvider>,
  );
}

function hrefIn(region: string, name: RegExp): string | null {
  return within(screen.getByRole("region", { name: region }))
    .getByRole("link", { name })
    .getAttribute("href");
}

describe("ManagementOverview", () => {
  it("opens the list behind every count", () => {
    renderOverview();
    const list = "/ru/board/applications?";
    const submitted = "submitted_from=2026-01-01&submitted_to=2026-12-31";
    const decided = "decided_from=2026-01-01&decided_to=2026-12-31";

    expect(hrefIn("Просрочки", /^2/)).toBe(`${list}stage=concept&stage_overdue=1`);
    expect(hrefIn("Путь заявок", /^11/)).toBe(`${list}${submitted}`);
    expect(hrefIn("Путь заявок", /^9/)).toBe(`${list}${submitted}&stage=screening`);
    expect(hrefIn("Решения", /^3/)).toBe(`${list}${decided}&status=approved`);
    expect(hrefIn("Причины отказов", /^2/)).toBe(`${list}${decided}&rejection_reason=weak_market`);
    expect(hrefIn("Регионы", /^6/)).toBe(`${list}${submitted}&region_id=r1`);
    expect(hrefIn("Нагрузка аналитиков", /^3/)).toBe(`${list}in_work=1&assigned_analyst_id=u1`);
    expect(hrefIn("Нагрузка аналитиков", /Не назначен/)).toBe(`${list}in_work=1&unassigned=1`);
  });

  it("marks a stage that takes longer than its target", () => {
    renderOverview();
    const table = screen.getByRole("table", { name: "Срок этапов, рабочих дней" });

    const late = within(table).getByRole("row", { name: /Первичный отбор/ });
    expect(within(late).getByText("дольше нормы")).toBeTruthy();
    expect(within(late).getByText("7,5")).toBeTruthy();
    const unknown = within(table).getByRole("row", { name: /Комитет/ });
    expect(within(unknown).getByText("—")).toBeTruthy();
    expect(within(unknown).queryByText("дольше нормы")).toBeNull();
  });

  it("shows a percentage only from five decisions", () => {
    renderOverview();
    expect(screen.getByText("Одобрено 3 из 4")).toBeTruthy();
  });

  it("shows the share of approvals for a larger sample", () => {
    renderOverview({ decisions: { approved: 3, rejected: 2 } });
    expect(screen.getByText(/Одобрено 60\s%/)).toBeTruthy();
  });

  it("keeps the current workload when the period is empty", () => {
    renderOverview({
      submitted: 0,
      decisions: { approved: 0, rejected: 0 },
      overdue: [],
    });

    expect(screen.getByText("За этот период заявок не было")).toBeTruthy();
    expect(screen.getByText("Просроченных этапов нет")).toBeTruthy();
    expect(screen.getByRole("table", { name: "Нагрузка аналитиков" })).toBeTruthy();
    expect(screen.queryByRole("table", { name: "Путь заявок" })).toBeNull();
  });
});
