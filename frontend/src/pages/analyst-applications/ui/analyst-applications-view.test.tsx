import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalystApplicationsView } from "./analyst-applications-view";

const replace = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
let search = "";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/applications",
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace, prefetch: vi.fn() }),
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
  search = "";
  vi.unstubAllGlobals();
});

describe("AnalystApplicationsView", () => {
  it("loads the list for the filters in the address and changes the address", async () => {
    search = "status=in_review&q=плод";
    serve([item]);
    renderView();

    expect(await screen.findByRole("link", { name: "APP-000001" })).toBeTruthy();
    expect(listCalls()[0]).toContain("status=in_review");
    expect(listCalls()[0]).toContain("q=%D0%BF%D0%BB%D0%BE%D0%B4");
    expect(screen.getByText("Страница 1 из 1, всего 1")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Итог проверки"), { target: { value: "not_eligible" } });

    expect(replace).toHaveBeenCalledWith(
      "/ru/analyst/applications?status=in_review&rule_overall=not_eligible&q=%D0%BF%D0%BB%D0%BE%D0%B4",
    );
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
    search = "status=in_review&overdue=1";
    serve([item]);
    renderView();

    const applied = await screen.findByRole("list", { name: "Применённые фильтры" });
    fireEvent.click(
      within(applied).getByRole("button", { name: "Убрать фильтр: На рассмотрении" }),
    );

    expect(replace).toHaveBeenCalledWith("/ru/analyst/applications?overdue=1");
    expect(
      screen.getByRole("button", { name: "Только просроченные" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });
});
