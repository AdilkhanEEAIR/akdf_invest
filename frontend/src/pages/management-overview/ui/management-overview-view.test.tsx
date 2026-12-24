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
});
