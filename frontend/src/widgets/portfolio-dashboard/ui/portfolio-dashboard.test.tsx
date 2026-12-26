import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortfolioDashboard } from "./portfolio-dashboard";

const push = vi.fn();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/portfolio",
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

const fetchMock = vi.fn<typeof fetch>();
let lagging = true;

const garden = {
  id: "p1",
  application_id: "a1",
  application_number: "APP-000008",
  title: "Интенсивный сад",
  organization_name: "ОсОО «Чуй Сад»",
  sector_id: "s1",
  region_id: "r1",
  status: "active",
  invested_amount: 400000,
  fund_share_percent: 40,
  planned_jobs: 25,
  investment_date: "2026-10-01",
  planned_exit_date: "2031-10-01",
  exited_at: null,
  exit_note: null,
  overdue_obligations: 0,
  breached_obligations: 0,
  released_amount: 150000,
  overdue_reports: 0,
  signals: [
    {
      metric: "revenue",
      period: "2026-Q3",
      plan_value: 220000,
      fact_value: 140000,
      deviation_percent: -36.4,
    },
  ],
};

const returns = [
  {
    project_id: "p1",
    title: "Интенсивный сад",
    status: "active",
    basis: "estimate",
    invested: 300000,
    received: 0,
    moic: 1.5,
    irr_percent: 9.4,
  },
  {
    project_id: "p9",
    title: "Юрточный городок",
    status: "exited",
    basis: "actual",
    invested: 240000,
    received: 351000,
    moic: 1.46,
    irr_percent: 13.1,
  },
];

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) => {
    const url = urlOf(input);
    if (url.includes("/portfolio/summary")) {
      return Promise.resolve(
        Response.json({
          projects_total: 2,
          active: 2,
          exited: 0,
          invested_amount: 800000,
          released_amount: 300000,
          planned_jobs: 50,
          fact_jobs: 44,
          by_sector: [{ id: "s1", projects: 2, invested_amount: 800000 }],
          by_region: [{ id: "r1", projects: 2, invested_amount: 800000 }],
          with_signals: [{ id: "p1", title: "Интенсивный сад", signals: 1 }],
        }),
      );
    }
    if (url.includes("/portfolio/returns")) {
      return Promise.resolve(Response.json({ items: returns }));
    }
    if (url.includes("/portfolio/projects")) {
      return Promise.resolve(
        Response.json({
          items: [
            lagging ? garden : { ...garden, signals: [] },
            { ...garden, id: "p2", title: "Цех упаковки", signals: [] },
          ],
          page: 1,
          page_size: 100,
          total: 2,
        }),
      );
    }
    const regions = url.includes("/regions");
    return Promise.resolve(
      Response.json({
        items: [
          {
            id: regions ? "r1" : "s1",
            code: regions ? "chui" : "horticulture",
            name_ru: regions ? "Чуйская область" : "Садоводство",
            name_ky: "x",
            name_en: "x",
            latitude: 42.8,
            longitude: 74.6,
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
  push.mockReset();
  lagging = true;
  vi.unstubAllGlobals();
});

function renderDashboard(cardHref?: string) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <PortfolioDashboard {...(cardHref ? { cardHref } : {})} map={<p>Карта</p>} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const plain = (element: Element | null) => (element?.textContent ?? "").replace(/\s/g, " ");

describe("PortfolioDashboard", () => {
  it("puts lagging projects first and the map last", async () => {
    renderDashboard("/analyst/portfolio");

    const lagging = await screen.findByRole("region", { name: "Отстают от плана" });
    expect(within(lagging).getByText("выручка в III кв. 2026 ниже плана на 36%")).toBeTruthy();
    expect(
      within(lagging).getByRole("link", { name: "Интенсивный сад" }).getAttribute("href"),
    ).toBe("/ru/analyst/portfolio/p1");
    const table = screen.getByRole("table", { name: "Все проекты" });
    const map = screen.getByText("Карта");
    expect(lagging.compareDocumentPosition(table)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByRole("heading", { name: "По регионам" }).compareDocumentPosition(map)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(await screen.findByText("Чуйская область")).toBeTruthy();
  });

  it("shows the figures and marks the lagging row", async () => {
    renderDashboard("/analyst/portfolio");

    const table = within(await screen.findByRole("table", { name: "Все проекты" }));
    expect(plain(screen.getByText("одобрено").parentElement)).toContain("800 000 $");
    expect(screen.getByText("2 из 2")).toBeTruthy();
    expect(screen.getByText("44 из 50")).toBeTruthy();
    const row = table.getByRole("link", { name: "Интенсивный сад" }).closest("tr");
    expect(row?.getAttribute("data-signals")).toBe("true");
    expect(within(row ?? document.body).getByText("отстаёт 1 показатель")).toBeTruthy();
    const calm = table.getByRole("link", { name: "Цех упаковки" }).closest("tr");
    expect(within(calm ?? document.body).getByText("отставаний нет")).toBeTruthy();

    fireEvent.click(within(calm ?? document.body).getByText("отставаний нет"));
    expect(push.mock.calls[0]?.[0]).toBe("/ru/analyst/portfolio/p2");
  });

  it("says that everything is on plan and has no links for the board", async () => {
    lagging = false;
    renderDashboard();

    expect(await screen.findByText("Все проекты идут по плану")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Отстают от плана" })).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("marks the returns of an open project as an estimate", async () => {
    renderDashboard();

    const table = within(await screen.findByRole("table", { name: "Доходность проектов" }));
    expect(table.getByRole("row", { name: /^Интенсивный сад/ }).textContent).toContain("оценка");
    const exited = table.getByRole("row", { name: /^Юрточный городок/ });
    expect(exited.textContent).not.toContain("оценка");
    expect(exited.textContent).toContain("13,1%");
  });
});
