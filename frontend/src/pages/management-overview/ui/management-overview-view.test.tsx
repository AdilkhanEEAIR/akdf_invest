import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ManagementOverviewView } from "./management-overview-view";

const replace = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
let search = "";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/board/overview",
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace, prefetch: vi.fn() }),
}));

function renderPage() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ManagementOverviewView role="board" />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      Response.json({
        date_from: "2026-01-01",
        date_to: "2026-02-01",
        submitted: 0,
        approved_of_submitted: 0,
        requested_amount: 0,
        overdue: [],
        funnel: [],
        durations: [],
        decisions: { approved: 0, rejected: 0 },
        rejection_reasons: [],
        regions: [],
        sectors: [],
        workload: [],
      }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  search = "";
  replace.mockReset();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("ManagementOverviewView", () => {
  it("reads the period from the address", async () => {
    search = "period=custom&from=2026-01-01&to=2026-02-01";
    renderPage();

    expect(await screen.findByText("За этот период заявок не было")).toBeTruthy();
    expect(screen.getByText("Просроченных этапов нет, решений за период нет")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Показать год" }));
    expect(replace.mock.calls.at(-1)?.[0]).toMatch(/\?period=year/);
    const [input] = fetchMock.mock.calls[0] ?? [];
    const url = input instanceof Request ? input.url : String(input);
    expect(url).toContain("/overview?date_from=2026-01-01&date_to=2026-02-01");
    expect(screen.getByRole("link", { name: "Скачать Excel" }).getAttribute("href")).toBe(
      "/api/v1/overview/export?date_from=2026-01-01&date_to=2026-02-01&locale=ru",
    );
  });

  it("puts the chosen period into the address", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Квартал" }));
    expect(replace.mock.calls[0]?.[0]).toBe("/ru/board/overview?period=quarter");

    fireEvent.click(screen.getByRole("button", { name: "Свои даты" }));
    fireEvent.change(screen.getByLabelText("С"), { target: { value: "2026-03-01" } });
    fireEvent.change(screen.getByLabelText("По"), { target: { value: "2026-02-01" } });
    expect(screen.getByRole("alert").textContent).toBe("Дата начала позже даты окончания.");
    fireEvent.change(screen.getByLabelText("По"), { target: { value: "2026-03-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Показать" }));
    expect(replace.mock.calls[1]?.[0]).toBe(
      "/ru/board/overview?period=custom&from=2026-03-01&to=2026-03-31",
    );
  });

  it("shows deadlines and makes a missing pack", async () => {
    search = "period=custom&from=2026-01-01&to=2026-02-01&tab=reports";
    const posted: unknown[] = [];
    const packs: unknown[] = [];
    const known = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((input, init) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (url.includes("/overview/reports")) {
        return Promise.resolve(
          Response.json({
            date_from: "2026-01-01",
            date_to: "2026-02-01",
            regions: [],
            stages: [{ code: "screening", title: "Первичный отбор", finished: 24, on_time: 18 }],
            analysts: [
              { analyst_id: "a1", name: "Айбек", applications: 2, finished: 3, on_time: 3 },
            ],
            pauses: [{ application_id: "x1", number: "APP-000003", title: "Сад", days: 5 }],
          }),
        );
      }
      if (url.includes("/overview/packs")) {
        if (init?.method === "POST") {
          const body: unknown = typeof init.body === "string" ? JSON.parse(init.body) : null;
          posted.push(body);
          const pack = {
            id: "p1",
            month: "2026-01",
            locale: "ru",
            created_at: "2026-02-01T00:00:00+00:00",
          };
          packs.push(pack);
          return Promise.resolve(Response.json(pack, { status: 201 }));
        }
        return Promise.resolve(Response.json({ items: [...packs], latest_month: "2026-01" }));
      }
      return known ? known(input, init) : Promise.reject(new Error(url));
    });
    renderPage();

    expect(await screen.findByText("В срок завершено 18 из 24 этапов")).toBeTruthy();
    expect(screen.getByText("мало данных")).toBeTruthy();
    expect(screen.getByRole("link", { name: "APP-000003 · Сад" }).getAttribute("href")).toBe(
      "/ru/board/applications/x1",
    );
    fireEvent.click(await screen.findByRole("button", { name: "Собрать" }));
    const file = await screen.findByRole("link", { name: /^Excel: январь 2026/ });
    expect(posted).toEqual([{ month: "2026-01", locale: "ru" }]);
    expect(file.getAttribute("href")).toBe("/api/v1/overview/packs/p1/xlsx");
  });
});
