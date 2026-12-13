import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortfolioProjectView } from "./portfolio-project-view";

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

const sent: unknown[] = [];

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/portfolio/p1",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

let detail = {
  ...garden,
  signal_threshold_percent: 20,
  metrics: [
    {
      period: "2026-Q3",
      metric: "revenue",
      plan_value: 220000,
      fact_value: 140000,
      updated_at: "2026-12-13T09:00:00Z",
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
    if (init?.method === "PUT" && typeof init.body === "string") {
      sent.push(JSON.parse(init.body));
      detail = {
        ...detail,
        signals: [],
        metrics: [{ ...detail.metrics[0], fact_value: 215000 }] as typeof detail.metrics,
      };
      return Promise.resolve(Response.json(detail));
    }
    if (url.includes("/portfolio/projects/")) {
      return Promise.resolve(Response.json(detail));
    }
    return Promise.resolve(Response.json({ items: [] }));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  sent.length = 0;
  vi.unstubAllGlobals();
});

describe("PortfolioProjectView", () => {
  it("shows the signal and clears it when the fact is corrected", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <PortfolioProjectView projectId="p1" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(
      await screen.findByText("Выручка, 2026-Q3: план 220 000, факт 140 000 (-36,4%)"),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Выручка, факт, 2026-Q3"), {
      target: { value: "215000" },
    });
    fireEvent.change(screen.getByLabelText("Новый квартал в формате 2027-Q1"), {
      target: { value: "2027-q1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Добавить квартал" }));
    fireEvent.change(screen.getByLabelText("Рабочие места, план, 2027-Q1"), {
      target: { value: "25" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить план и факт" }));

    await waitFor(() => {
      expect(screen.queryByText(/Факт ниже плана/)).toBeNull();
    });
    expect(sent).toEqual([
      {
        items: [
          { period: "2026-Q3", metric: "revenue", plan_value: 220000, fact_value: 215000 },
          { period: "2027-Q1", metric: "jobs", plan_value: 25, fact_value: null },
        ],
      },
    ]);
    expect(screen.getByRole("button", { name: "Зафиксировать выход" })).toBeTruthy();
  });

  it("asks for confirmation before recording the exit", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <PortfolioProjectView projectId="p1" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );
    const posted = () =>
      fetchMock.mock.calls.some(
        ([input, init]) => init?.method === "POST" && urlOf(input).includes("/exit"),
      );

    fireEvent.change(await screen.findByLabelText("Дата выхода"), {
      target: { value: "2027-06-01" },
    });
    fireEvent.change(screen.getByLabelText("Комментарий"), {
      target: { value: "Выкуп доли основателем" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Зафиксировать выход" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(posted()).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Зафиксировать" }));

    await waitFor(() => {
      expect(posted()).toBe(true);
    });
  });
});
