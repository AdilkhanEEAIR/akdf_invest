import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MyTasksView } from "./my-tasks-view";

const fetchMock = vi.fn<typeof fetch>();

function task(
  id: string,
  group: string,
  reasons: { kind: string; count: number; text?: string }[],
  due: string,
) {
  return {
    application_id: id,
    number: `APP-${id}`,
    title: `Проект ${id}`,
    organization_name: "ОсОО «Тест»",
    stage_name: "Концепция",
    due_at: due,
    group,
    reasons: reasons.map((reason) => ({ text: null, ...reason })),
  };
}

function serve(items: unknown[], total = items.length) {
  fetchMock.mockImplementation(() => Promise.resolve(Response.json({ items, total, urgent: 0 })));
}

function renderView() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <MyTasksView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("MyTasksView", () => {
  it("groups the applications and says what to do", async () => {
    serve([
      task(
        "1",
        "overdue",
        [
          { kind: "answer", count: 1 },
          { kind: "documents", count: 2 },
        ],
        "2020-01-01T10:00:00Z",
      ),
      task("2", "overdue", [{ kind: "unassigned", count: 1 }], "2020-01-01T10:00:00Z"),
      task("3", "today", [{ kind: "stage", count: 1 }], "2099-01-01T10:00:00Z"),
      task("4", "later", [{ kind: "documents", count: 5 }], "2099-01-28T10:00:00Z"),
    ]);
    renderView();

    const late = within(await screen.findByRole("region", { name: /Просрочено/ }));
    expect(late.getByText("Заявитель ответил")).toBeTruthy();
    expect(late.getByText("2 документа ждут проверки")).toBeTruthy();
    expect(late.getByText("ОсОО «Тест» · Концепция")).toBeTruthy();
    expect(late.getByText(/^Просрочен на/)).toBeTruthy();
    expect(screen.getByText("Ждут вас 3 заявки, просрочена 1, 1 без аналитика")).toBeTruthy();
    expect(
      within(screen.getByRole("region", { name: /Сегодня/ })).getByText("Скоро срок этапа"),
    ).toBeTruthy();
    const later = within(screen.getByRole("region", { name: /Позже/ }));
    expect(later.getByText("До 28 янв.")).toBeTruthy();
    expect(later.getByRole("link", { name: "Открыть: Проект 4" }).getAttribute("href")).toBe(
      "/ru/analyst/applications/4?tab=documents",
    );
    expect(screen.getAllByRole("heading", { level: 2 }).map((title) => title.textContent)).toEqual([
      "Просрочено1",
      "Сегодня1",
      "Без аналитика1",
      "Позже1",
    ]);
    const free = within(screen.getByRole("region", { name: /Без аналитика/ }));
    expect(free.getByRole("link", { name: "Проект 2" }).getAttribute("href")).toBe(
      "/ru/analyst/applications/2",
    );
    expect(
      screen
        .getAllByRole("link", { name: /^Открыть:/ })
        .filter((link) => /(^|\s)bg-brand(\s|$)/.test(link.className)).length,
    ).toBe(1);
  });

  it("leads to the board when nothing waits", async () => {
    serve([]);
    renderView();

    expect(await screen.findByText("Сейчас от вас ничего не ждут")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Открыть доску" }).getAttribute("href")).toBe(
      "/ru/analyst/pipeline",
    );
  });

  it("says when the list is cut", async () => {
    serve([task("1", "week", [{ kind: "stage", count: 1 }], "2099-01-01T10:00:00Z")], 101);
    renderView();

    expect(await screen.findByText(/Показаны первые 1 из 101/)).toBeTruthy();
  });

  it("names the next step and leads to the contacts", async () => {
    serve([
      task(
        "1",
        "today",
        [{ kind: "contact", count: 1, text: "Получить договор" }],
        "2099-01-01T10:00:00Z",
      ),
      task(
        "2",
        "week",
        [{ kind: "contact", count: 3, text: "Перезвонить" }],
        "2099-01-05T10:00:00Z",
      ),
    ]);
    renderView();

    expect(await screen.findByText("Получить договор")).toBeTruthy();
    expect(screen.getByText("Перезвонить и ещё 2 шага")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Проект 1" }).getAttribute("href")).toBe(
      "/ru/analyst/applications/1?tab=contacts",
    );
  });
});
