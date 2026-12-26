import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventCalendarView } from "./event-calendar-view";

const push = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
let search = "";
let active = false;

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/calendar",
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

function event(kind: string, day: string, changes: object = {}) {
  return {
    kind,
    day,
    application_id: `a-${kind}`,
    number: "APP-000001",
    title: "Малая ГЭС",
    project_id: null,
    text: null,
    is_overdue: false,
    ...changes,
  };
}

let items: object[] = [];

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  search = "month=2020-01";
  active = false;
  items = [
    event("stage", "2020-01-14", { is_overdue: true }),
    event("contact", "2020-01-15", { text: "Получить договор" }),
    event("exit", "2020-01-20", { project_id: "p1" }),
    event("decision", "2020-02-01"),
  ];
  fetchMock.mockImplementation((input, init) => {
    if (urlOf(input).endsWith("/calendar/subscription")) {
      if (init?.method === "POST") {
        active = true;
        return Promise.resolve(Response.json({ token: "secret" }, { status: 201 }));
      }
      if (init?.method === "DELETE") {
        active = false;
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return Promise.resolve(
        Response.json({ active, created_at: active ? "2026-12-26T09:00:00Z" : null }),
      );
    }
    return Promise.resolve(Response.json({ items }));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  push.mockReset();
  vi.unstubAllGlobals();
});

function renderView(role: "analyst" | "board" = "analyst") {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <EventCalendarView role={role} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("EventCalendarView", () => {
  it("puts events on their days and links them to the right place", async () => {
    renderView();

    const table = within(await screen.findByRole("table", { name: "Январь 2020" }));
    expect(table.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Пн",
      "Вт",
      "Ср",
      "Чт",
      "Пт",
      "Сб",
      "Вс",
    ]);
    const late = table.getByRole("link", { name: /^Этап APP-000001 ?просрочено: Малая ГЭС$/ });
    expect(late.closest("td")?.getAttribute("data-day")).toBe("2020-01-14");
    expect(table.getByRole("link", { name: /^Шаг/ }).getAttribute("href")).toBe(
      "/ru/analyst/applications/a-contact?tab=contacts",
    );
    expect(table.getByRole("link", { name: /^Выход/ }).getAttribute("href")).toBe(
      "/ru/analyst/portfolio/p1",
    );
    expect(screen.getByText("За месяц 3 события, просрочено 1")).toBeTruthy();
    expect(urlOf(fetchMock.mock.calls[0]?.[0] ?? "")).toBe(
      "/api/v1/calendar?from=2019-12-30&to=2020-02-02",
    );
  });

  it("folds a busy day into a link to the list", async () => {
    items = Array.from({ length: 5 }, (_, index) =>
      event("stage", "2020-01-14", { application_id: `a${String(index)}` }),
    );
    renderView();

    const table = within(await screen.findByRole("table"));
    expect(table.getAllByRole("link", { name: /^Этап/ })).toHaveLength(3);
    expect(table.getByRole("link", { name: "ещё 2" }).getAttribute("href")).toBe(
      "/ru/analyst/calendar?month=2020-01&view=list#day-2020-01-14",
    );
  });

  it("keeps the month and the filters in the address", async () => {
    renderView();
    await screen.findByRole("table");

    fireEvent.click(screen.getByRole("button", { name: "Предыдущий месяц" }));
    expect(push).toHaveBeenLastCalledWith("/ru/analyst/calendar?month=2019-12", { scroll: false });
    fireEvent.click(screen.getByRole("button", { name: "Только мои" }));
    expect(push).toHaveBeenLastCalledWith("/ru/analyst/calendar?month=2020-01&mine=1", {
      scroll: false,
    });
    fireEvent.click(screen.getByRole("button", { name: "К сегодняшнему дню" }));
    expect(push).toHaveBeenLastCalledWith("/ru/analyst/calendar", { scroll: false });
  });

  it("shows the list with the step and sends the board to its own card", async () => {
    search = "month=2020-01&view=list&mine=1";
    renderView("board");

    const day = within(await screen.findByRole("region", { name: "15 января, среда" }));
    expect(screen.queryByRole("table")).toBeNull();
    expect(day.getByText("APP-000001 · Получить договор")).toBeTruthy();
    expect(day.getByRole("link", { name: "Малая ГЭС" }).getAttribute("href")).toBe(
      "/ru/board/applications/a-contact",
    );
    expect(screen.queryByRole("button", { name: "Только мои" })).toBeNull();
    expect(urlOf(fetchMock.mock.calls[0]?.[0] ?? "")).not.toContain("mine");
  });

  it("says that a month is empty", async () => {
    items = [];
    renderView();

    expect(await screen.findByText("В этом месяце событий нет")).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("creates the link once and switches it off", async () => {
    renderView();

    fireEvent.click(screen.getByRole("button", { name: "Подписаться" }));
    fireEvent.click(await screen.findByRole("button", { name: "Создать ссылку" }));

    const link = await screen.findByRole("textbox", { name: "Ссылка на календарь" });
    expect(link.getAttribute("value")).toBe(
      `${window.location.origin}/api/v1/calendar.ics?token=secret`,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Отключить" }));
    await waitFor(() => {
      expect(screen.queryByRole("textbox")).toBeNull();
    });
    expect(await screen.findByRole("button", { name: "Создать ссылку" })).toBeTruthy();
  });
});
