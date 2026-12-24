import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalystApplicationsView } from "./analyst-applications-view";

const replace = vi.fn();
const push = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
let search = "";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/applications",
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push, replace, prefetch: vi.fn() }),
}));

const item = {
  id: "a1",
  number: "APP-000001",
  title: "Переработка плодов",
  status: "in_review",
  organization_name: "ОсОО «Ала-Тоо Агро»",
  sector_id: null,
  requested_amount: 400_000,
  assigned_analyst_id: null,
  assigned_analyst_name: null,
  rule_overall: "eligible",
  submitted_at: "2026-12-01T10:00:00Z",
  decision_due_at: "2027-02-01T10:00:00Z",
  created_at: "2026-12-01T09:00:00Z",
  current_stage: {
    code: "appraisal",
    name: "Экспертиза",
    position: 3,
    total: 4,
    due_at: "2027-01-28T12:00:00Z",
    is_overdue: false,
    is_paused: false,
  },
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function serve(items: unknown[]) {
  fetchMock.mockImplementation((input) => {
    const url = urlOf(input);
    if (url.includes("/references/")) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    if (url.endsWith("/auth/me")) {
      return Promise.resolve(
        Response.json({
          user: {
            id: "u-analyst",
            email: "analyst@example.test",
            full_name: "Аналитик",
            role: "analyst",
            organization_id: null,
            locale: "ru",
            is_active: true,
          },
        }),
      );
    }
    return Promise.resolve(Response.json({ items, page: 1, page_size: 20, total: items.length }));
  });
}

function listCalls(): string[] {
  return fetchMock.mock.calls
    .map(([input]) => urlOf(input))
    .filter((url) => url.includes("/applications?"));
}

function renderView() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <AnalystApplicationsView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
  push.mockReset();
  search = "";
  vi.unstubAllGlobals();
});

describe("AnalystApplicationsView", () => {
  it("loads the list for the filters in the address and changes the address", async () => {
    search = "status=in_review&q=плод";
    serve([item]);
    renderView();

    const link = await screen.findByRole("link", { name: "Переработка плодов" });
    expect(link.getAttribute("href")).toBe("/ru/analyst/applications/a1");
    const row = within(link.closest("tr") ?? document.body);
    expect(row.getByText("APP-000001 · ОсОО «Ала-Тоо Агро»")).toBeTruthy();
    expect(row.getByText("Экспертиза, до 28 янв.")).toBeTruthy();
    expect(row.getByText("Свободна")).toBeTruthy();
    expect(row.getByText("Решение до")).toBeTruthy();
    expect(row.getByText("1 февр.")).toBeTruthy();
    expect(listCalls()[0]).toContain("status=in_review");
    expect(listCalls()[0]).toContain("q=%D0%BF%D0%BB%D0%BE%D0%B4");
    expect(screen.getByText("Страница 1 из 1, всего 1")).toBeTruthy();

    const open = screen.getByRole("button", { name: "Фильтры, включено: 1" });
    fireEvent.click(open);
    const panel = within(await screen.findByRole("dialog", { name: "Фильтры" }));
    fireEvent.change(panel.getByLabelText("Итог проверки"), { target: { value: "not_eligible" } });

    expect(replace).toHaveBeenCalledWith(
      "/ru/analyst/applications?status=in_review&rule_overall=not_eligible&q=%D0%BF%D0%BB%D0%BE%D0%B4",
    );
  });

  it("opens the card from anywhere in the row", async () => {
    serve([item]);
    renderView();

    fireEvent.click(await screen.findByText("400 000 $"));

    expect(push).toHaveBeenCalledWith("/ru/analyst/applications/a1");
  });

  it("offers to reset filters when nothing is found", async () => {
    search = "overdue=1";
    serve([]);
    renderView();

    fireEvent.click(await screen.findByRole("button", { name: "Сбросить фильтры" }));

    expect(replace).toHaveBeenCalledWith("/ru/analyst/applications");
  });

  it("filters by the current analyst when mine is on", async () => {
    search = "mine=1";
    serve([item]);
    renderView();

    await waitFor(() => {
      expect(listCalls().some((url) => url.includes("assigned_analyst_id=u-analyst"))).toBe(true);
    });
  });

  it("removes an applied filter with its chip", async () => {
    search = "status=in_review&stage_overdue=1";
    serve([item]);
    renderView();

    const applied = await screen.findByRole("list", { name: "Применённые фильтры" });
    fireEvent.click(
      within(applied).getByRole("button", { name: "Убрать фильтр: На рассмотрении" }),
    );

    expect(replace).toHaveBeenCalledWith("/ru/analyst/applications?stage_overdue=1");
    expect(within(applied).getByText("Просрочен этап")).toBeTruthy();
    expect(listCalls()[0]).toContain("stage_overdue=true");
    fireEvent.click(screen.getByRole("button", { name: "Сбросить" }));
    expect(replace).toHaveBeenLastCalledWith("/ru/analyst/applications");
  });
});
