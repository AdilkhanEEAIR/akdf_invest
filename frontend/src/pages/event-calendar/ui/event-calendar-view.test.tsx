import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EventCalendarView } from "./event-calendar-view";

const push = vi.fn();
const scrolled = vi.fn();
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
  Element.prototype.scrollIntoView = scrolled;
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
  scrolled.mockReset();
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
  it("lists the days with their events and the start of the next month", async () => {
    renderView();

    const late = within(await screen.findByRole("region", { name: "14 января, вторник" }));
    expect(late.getByText("просрочено")).toBeTruthy();
    expect(late.getByText("Срок этапа")).toBeTruthy();
    expect(late.getByRole("link", { name: "Малая ГЭС" }).getAttribute("href")).toBe(
      "/ru/analyst/applications/a-stage",
    );
    const contact = within(screen.getByRole("region", { name: "15 января, среда" }));
    expect(contact.getByText("APP-000001 · Получить договор")).toBeTruthy();
    expect(contact.getByRole("link", { name: "Малая ГЭС" }).getAttribute("href")).toBe(
      "/ru/analyst/applications/a-contact?tab=contacts",
    );
    const exit = within(screen.getByRole("region", { name: "20 января, понедельник" }));
    expect(exit.getByRole("link", { name: "Малая ГЭС" }).getAttribute("href")).toBe(
      "/ru/analyst/portfolio/p1",
    );
    expect(screen.getByRole("heading", { name: "Февраль 2020" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "1 февраля, суббота" })).toBeTruthy();
    expect(screen.getByText("За месяц 3 события, просрочено 1")).toBeTruthy();
    expect(urlOf(fetchMock.mock.calls[0]?.[0] ?? "")).toBe(
      "/api/v1/calendar?from=2020-01-01&to=2020-02-29",
    );
  });

  it("scrolls to the chosen day and adds a free one to the list", async () => {
    renderView();
    const table = within(await screen.findByRole("grid", { name: "Январь 2020" }));
    expect(table.getAllByRole("columnheader")).toHaveLength(7);

    fireEvent.click(table.getByRole("button", { name: "среда, 15 января, 1 событие" }));
    expect(scrolled.mock.contexts[0]).toBe(
      screen.getByRole("region", { name: "15 января, среда" }),
    );
    fireEvent.click(table.getByRole("button", { name: "четверг, 16 января, событий нет" }));

    const day = within(screen.getByRole("region", { name: "16 января, четверг" }));
    expect(day.getByText("На этот день ничего не назначено.")).toBeTruthy();
    expect(scrolled).toHaveBeenCalledTimes(2);
  });

  it("moves between the days with the arrow keys", async () => {
    renderView();
    const table = within(await screen.findByRole("grid"));
    const start = table.getByRole("button", { name: /^вторник, 14 января/ });
    expect(start.tabIndex).toBe(0);

    fireEvent.keyDown(start, { key: "ArrowDown" });

    expect(document.activeElement?.closest("[data-day]")?.getAttribute("data-day")).toBe(
      "2020-01-21",
    );
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("always has today in the current month", async () => {
    search = "";
    items = [];
    renderView();

    expect(await screen.findByText("сегодня")).toBeTruthy();
    expect(screen.getByText("На этот день ничего не назначено.")).toBeTruthy();
  });

  it("answers at once and keeps every choice in the address", async () => {
    renderView();
    await screen.findByRole("grid");

    fireEvent.click(screen.getByRole("button", { name: "Предыдущий месяц" }));
    expect(push).toHaveBeenLastCalledWith("/ru/analyst/calendar?month=2019-12", { scroll: false });
    fireEvent.click(await screen.findByRole("button", { name: "Предыдущий месяц" }));
    expect(push).toHaveBeenLastCalledWith("/ru/analyst/calendar?month=2019-11", { scroll: false });
    fireEvent.click(screen.getByRole("button", { name: "Только мои" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Вид события" }), {
      target: { value: "exit" },
    });
    fireEvent.click(screen.getByRole("button", { name: "По заявкам" }));
    expect(push).toHaveBeenLastCalledWith(
      "/ru/analyst/calendar?month=2019-11&view=scale&kind=exit&mine=1",
      { scroll: false },
    );
    fireEvent.click(screen.getByRole("button", { name: "К сегодняшнему дню" }));
    expect(push).toHaveBeenLastCalledWith("/ru/analyst/calendar?view=scale&kind=exit&mine=1", {
      scroll: false,
    });
  });

  it("opens the next month from the list", async () => {
    renderView();

    fireEvent.click(await screen.findByRole("button", { name: "Открыть месяц" }));
    expect(push).toHaveBeenLastCalledWith("/ru/analyst/calendar?month=2020-02", { scroll: false });
  });

  it("shows only the chosen kind", async () => {
    search = "month=2020-01&kind=exit";
    renderView();

    expect(await screen.findByRole("region", { name: "20 января, понедельник" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "14 января, вторник" })).toBeNull();
    expect(screen.getByText("За месяц 1 событие")).toBeTruthy();
  });

  it("puts the terms of one application in one row and sends the board to its own card", async () => {
    items = [
      event("stage", "2020-01-14", { application_id: "a1", is_overdue: true }),
      event("exit", "2020-01-20", { application_id: "a2", title: "Теплицы" }),
      event("decision", "2020-02-01", { application_id: "a1" }),
    ];
    search = "month=2020-01&view=scale&mine=1";
    renderView("board");

    const links = await screen.findAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/ru/board/applications/a1",
      "/ru/board/applications/a2",
    ]);
    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.getByText(/^Срок этапа, 14 янв/)).toBeTruthy();
    expect(screen.getByText(/^Срок решения, 1 февр/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Только мои" })).toBeNull();
    expect(screen.queryByRole("option", { name: "Следующий шаг" })).toBeNull();
    expect(urlOf(fetchMock.mock.calls[0]?.[0] ?? "")).not.toContain("mine");
  });

  it("says that a month is empty", async () => {
    items = [];
    renderView();

    expect(await screen.findByText("В этом месяце событий нет")).toBeTruthy();
    expect(screen.getByText("В этом и следующем месяце таких событий нет.")).toBeTruthy();
    expect(screen.getByRole("grid")).toBeTruthy();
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
