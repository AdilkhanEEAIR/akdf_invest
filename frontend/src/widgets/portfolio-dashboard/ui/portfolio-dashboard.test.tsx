import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortfolioDashboard } from "./portfolio-dashboard";

const fetchMock = vi.fn<typeof fetch>();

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
          planned_jobs: 50,
          fact_jobs: 44,
          by_sector: [{ id: "s1", projects: 2, invested_amount: 800000 }],
          by_region: [{ id: "r1", projects: 2, invested_amount: 800000 }],
          with_signals: [{ id: "p1", title: "Интенсивный сад", signals: 1 }],
        }),
      );
    }
    if (url.includes("/portfolio/projects")) {
      return Promise.resolve(
        Response.json({
          items: [garden, { ...garden, id: "p2", title: "Цех упаковки", signals: [] }],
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
  vi.unstubAllGlobals();
});

describe("PortfolioDashboard", () => {
  it("shows totals, distributions and the lagging project", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <PortfolioDashboard
            projectHref={(id) => `/analyst/portfolio/${id}`}
            link={(href, label) => <a href={href}>{label}</a>}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText("800 000 USD")).toBeTruthy();
    expect(screen.getByText("2: активных 2, завершённых 0")).toBeTruthy();
    expect(screen.getByText("50 по плану, 44 по факту")).toBeTruthy();
    expect(await screen.findByText("Чуйская область")).toBeTruthy();
    const row = screen.getByRole("link", { name: "Интенсивный сад" }).closest("tr");
    expect(row?.getAttribute("data-signals")).toBe("true");
    expect(within(row ?? document.body).getByText("Выручка 2026-Q3: -36,4% к плану")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Интенсивный сад" }).getAttribute("href")).toBe(
      "/analyst/portfolio/p1",
    );
  });
});
