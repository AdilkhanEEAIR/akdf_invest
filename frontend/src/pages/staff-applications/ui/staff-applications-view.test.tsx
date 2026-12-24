import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StaffApplicationsView } from "./staff-applications-view";

const replace = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
let search = "";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/board/applications",
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace, prefetch: vi.fn() }),
}));

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

const item = {
  id: "a1",
  number: "APP-000001",
  title: "Переработка плодов",
  status: "rejected",
  organization_name: "ОсОО «Ала-Тоо Агро»",
  sector_id: null,
  requested_amount: 400_000,
  assigned_analyst_id: null,
  assigned_analyst_name: null,
  rule_overall: "eligible",
  submitted_at: "2026-12-01T10:00:00Z",
  decision_due_at: "2027-02-01T10:00:00Z",
  created_at: "2026-12-01T09:00:00Z",
};

function serve(items: unknown[]) {
  fetchMock.mockImplementation((input) => {
    const url = urlOf(input);
    if (url.includes("/references/rejection-reasons")) {
      return Promise.resolve(
        Response.json({ items: [{ code: "weak_market", name: "Слабый рынок" }] }),
      );
    }
    if (url.includes("/references/")) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    if (url.includes("/overview")) {
      return Promise.resolve(Response.json({}, { status: 500 }));
    }
    return Promise.resolve(Response.json({ items, page: 1, page_size: 20, total: items.length }));
  });
}

function renderPage(role: "board" | "admin") {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <StaffApplicationsView role={role} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  search = "";
  replace.mockReset();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("StaffApplicationsView", () => {
  it("shows and removes the conditions that came from the overview", async () => {
    search = "rejection_reason=weak_market&decided_from=2026-01-01&decided_to=2026-12-31";
    serve([item]);
    renderPage("board");

    const link = await screen.findByRole("link", { name: "Переработка плодов" });
    expect(link.getAttribute("href")).toBe("/ru/board/applications/a1");
    const request = fetchMock.mock.calls
      .map(([input]) => urlOf(input))
      .find((url) => url.includes("/applications?"));
    expect(request).toContain("rejection_reason=weak_market&decided_from=2026-01-01");
    expect(await screen.findByText("Причина: Слабый рынок")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Убрать условие: Решены/ }));
    expect(replace.mock.calls[0]?.[0]).toBe("/ru/board/applications?rejection_reason=weak_market");
  });

  it("lists applications for the administrator without links to cards", async () => {
    serve([item]);
    renderPage("admin");

    expect(await screen.findByText("APP-000001 · ОсОО «Ала-Тоо Агро»")).toBeTruthy();
    expect(screen.getByText("Переработка плодов")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Переработка плодов" })).toBeNull();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "Заявка",
      "Статус",
      "Сумма",
      "Проверка",
      "Аналитик",
      "Решение до",
    ]);
    expect(screen.queryByText(/дошедшие до комитета/)).toBeNull();
  });

  it("offers to drop the conditions when nothing matches", async () => {
    search = "in_work=1&unassigned=1";
    serve([]);
    renderPage("admin");

    fireEvent.click(await screen.findByRole("button", { name: "Убрать условия" }));
    expect(replace.mock.calls[0]?.[0]).toBe("/ru/board/applications");
  });
});
