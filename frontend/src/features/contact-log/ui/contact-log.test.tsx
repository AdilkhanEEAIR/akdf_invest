import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { ContactLog } from "./contact-log";

const fetchMock = vi.fn<typeof fetch>();
let items: Record<string, unknown>[] = [];

function contact(id: string, changes: Record<string, unknown> = {}) {
  return {
    id,
    application_id: "a1",
    kind: "call",
    happened_at: "2026-12-23T08:30:20Z",
    participants: "Директор",
    summary: "Уточнили срок поставки.",
    next_step: null,
    next_step_due: null,
    step_done_at: null,
    step_done_by_name: null,
    author_id: "u1",
    author_name: "Айбек Аналитиков",
    created_at: "2026-12-23T08:40:00Z",
    is_edited: false,
    can_edit: false,
    ...changes,
  };
}

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function sent(method: string) {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === method);
  const body = call?.[1]?.body;
  return {
    url: call ? urlOf(call[0]) : null,
    body: typeof body === "string" ? (JSON.parse(body) as Record<string, unknown>) : null,
  };
}

function renderLog() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <ContactLog applicationId="a1" />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

beforeEach(() => {
  items = [];
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((_, init) =>
    Promise.resolve(
      Response.json(init?.method && init.method !== "GET" ? contact("saved") : { items }),
    ),
  );
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("ContactLog", () => {
  it("shows entries by day with open, late and finished steps", async () => {
    items = [
      contact("1", { next_step: "Получить договор", next_step_due: "2099-01-13" }),
      contact("2", { next_step: "Перезвонить", next_step_due: "2020-01-13", is_edited: true }),
      contact("3", {
        kind: "visit",
        happened_at: "2026-12-18T05:00:00Z",
        next_step: "Запросить фото",
        next_step_due: "2026-12-20",
        step_done_at: "2026-12-19T05:00:00Z",
      }),
    ];
    renderLog();

    const recent = within(await screen.findByRole("region", { name: /^23 декабря 2026/ }));
    expect(recent.getAllByText("Звонок · Директор")).toHaveLength(2);
    expect(recent.getByText("до 13 января")).toBeTruthy();
    expect(recent.getByText("срок был 13 января")).toBeTruthy();
    expect(recent.getByText("Айбек Аналитиков · изменено")).toBeTruthy();
    const early = within(screen.getByRole("region", { name: /^18 декабря 2026/ }));
    expect(early.getByText("сделано 19 декабря")).toBeTruthy();
    expect(early.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("button", { name: "Изменить" })).toBeNull();
  });

  it("marks a step as done", async () => {
    items = [contact("1", { next_step: "Получить договор", next_step_due: "2099-01-13" })];
    renderLog();

    fireEvent.click(await screen.findByRole("button", { name: "Сделано: Получить договор" }));

    await waitFor(() => {
      expect(sent("POST").url).toContain("/contacts/1/step-done");
    });
    expect(await screen.findByText("Шаг отмечен выполненным")).toBeTruthy();
  });

  it("checks the form before saving a new entry", async () => {
    renderLog();
    expect(await screen.findByText("Контактов пока нет")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Записать контакт" }));

    const dialog = within(await screen.findByRole("dialog"));
    expect(screen.queryByLabelText("Срок шага")).toBeNull();
    type("Следующий шаг, необязательно", "Получить договор");
    fireEvent.click(dialog.getByRole("button", { name: "Записать контакт" }));
    expect(dialog.getAllByText("Заполните поле")).toHaveLength(3);
    expect(document.activeElement).toBe(screen.getByLabelText("Кто участвовал"));
    expect(sent("POST").url).toBeNull();

    type("Когда", "2026-12-20T10:00");
    type("Срок шага", "2026-12-19");
    fireEvent.click(dialog.getByRole("button", { name: "Записать контакт" }));
    expect(dialog.getByText("Срок не может быть раньше дня контакта")).toBeTruthy();

    type("Вид контакта", "meeting");
    type("Кто участвовал", " Директор ");
    type("О чём говорили", "Обсудили поставку");
    type("Срок шага", "2026-12-28");
    fireEvent.click(dialog.getByRole("button", { name: "Записать контакт" }));

    await waitFor(() => {
      expect(sent("POST").body).toEqual({
        kind: "meeting",
        happened_at: new Date("2026-12-20T10:00").toISOString(),
        participants: "Директор",
        summary: "Обсудили поставку",
        next_step: "Получить договор",
        next_step_due: "2026-12-28",
      });
    });
    expect(await screen.findByText("Контакт записан")).toBeTruthy();
  });

  it("edits an own entry and keeps its exact time", async () => {
    items = [
      contact("1", { can_edit: true, next_step: "Получить договор", next_step_due: "2099-01-13" }),
    ];
    renderLog();

    fireEvent.click(await screen.findByRole("button", { name: "Изменить" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Изменить запись" }));
    type("Следующий шаг, необязательно", "");
    fireEvent.click(dialog.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => {
      expect(sent("PATCH").body).toMatchObject({
        happened_at: "2026-12-23T08:30:20Z",
        next_step: null,
        next_step_due: null,
      });
    });
    expect(sent("PATCH").url).toContain("/contacts/1");
  });
});
