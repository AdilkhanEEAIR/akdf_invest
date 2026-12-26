import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Letter } from "@/entities/letter";
import { ToastProvider } from "@/shared/ui";
import { LetterCardView } from "./letter-card-view";

const incoming: Letter = {
  id: "l1",
  direction: "incoming",
  number: "IN-2026-0001",
  registered_on: "2026-12-20",
  counterparty: "Министерство экономики",
  subject: "О поддержке предприятий",
  status: "registered",
  due_on: null,
  is_overdue: false,
  created_at: "2026-12-20T04:00:00Z",
  body: "Просят прислать сведения.",
  their_number: "15-3/77",
  their_date: "2026-12-18",
  note: null,
  file_name: null,
  revision: 1,
  created_by: "Аида Аналитик",
  application: { id: "a1", number: "APP-000001", title: "Интенсивный сад" },
  reply_to: null,
  replies: [],
  resolutions: [],
  approvals: [],
  past_approvals: [],
  can_edit: false,
  can_file: false,
  can_resolve: false,
  can_send: false,
  can_decide: false,
  can_mark_sent: false,
  can_cancel: false,
  can_reply: false,
};
const draft: Letter = {
  ...incoming,
  direction: "outgoing",
  number: null,
  registered_on: null,
  status: "on_approval",
  approvals: [
    {
      position: 1,
      approver_name: "Марат Правление",
      decided_by_name: null,
      decision: "pending",
      note: null,
      decided_at: null,
    },
  ],
};
const people = {
  items: [
    { id: "u1", full_name: "Аида Аналитик", role: "analyst", substitute_name: "Бакыт Замена" },
    { id: "u2", full_name: "Азиз Админ", role: "admin", substitute_name: null },
  ],
};
const fetchMock = vi.fn<typeof fetch>();
const push = vi.hoisted(() => vi.fn());

vi.mock("@/shared/i18n", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ push }),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function show(letter: Letter, area: "analyst" | "board" | "admin") {
  fetchMock.mockImplementation((input) => {
    const url = input instanceof Request ? input.url : input.toString();
    return Promise.resolve(Response.json(url.endsWith("/people") ? people : letter));
  });
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <LetterCardView letterId="l1" area={area} />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function sent(): unknown[] {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "POST")
    .map(([url, init]) => [
      url instanceof Request ? url.url : url.toString(),
      typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : null,
    ]);
}

describe("LetterCardView", () => {
  it("lets the board give one resolution to several people", async () => {
    show({ ...incoming, can_resolve: true }, "board");

    fireEvent.click(await screen.findByRole("button", { name: "Поставить резолюцию" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Резолюция" }));
    fireEvent.click(await sheet.findByLabelText(/Аида Аналитик/));
    fireEvent.click(sheet.getByLabelText(/Азиз Админ/));
    expect(sheet.getByText(/Бакыт Замена/)).toBeTruthy();
    fireEvent.click(sheet.getByRole("button", { name: "Поставить резолюцию" }));
    expect(sheet.getByText("Напишите, что сделать")).toBeTruthy();
    expect(sent()).toEqual([]);

    fireEvent.change(sheet.getByLabelText("Что сделать"), { target: { value: "Ответить" } });
    fireEvent.change(sheet.getByLabelText("Срок"), { target: { value: "2099-01-10" } });
    fireEvent.click(sheet.getByRole("button", { name: "Поставить резолюцию" }));

    await waitFor(() => {
      expect(sent()).toEqual([
        [
          "/api/v1/letters/l1/resolutions",
          { text: "Ответить", due_on: "2099-01-10", executor_ids: ["u1", "u2"] },
        ],
      ]);
    });
  });

  it("asks for a remark before sending a letter back", async () => {
    show({ ...draft, can_decide: true }, "admin");

    fireEvent.click(await screen.findByRole("button", { name: "Вернуть" }));
    const dialog = within(await screen.findByRole("alertdialog"));
    const confirm = dialog.getByRole("button", { name: "Вернуть" });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(dialog.getByLabelText("Что исправить"), { target: { value: "Нет даты" } });
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(sent()).toEqual([
        ["/api/v1/letters/l1/decide", { decision: "returned", note: "Нет даты" }],
      ]);
    });
  });

  it("sends a draft to the chosen people in order", async () => {
    show({ ...draft, status: "draft", approvals: [], can_send: true }, "analyst");

    fireEvent.click(await screen.findByRole("button", { name: "Отправить на согласование" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Согласование" }));
    const select = await sheet.findByLabelText("Добавить согласующего");
    fireEvent.change(select, { target: { value: "u1" } });
    fireEvent.change(select, { target: { value: "u2" } });
    fireEvent.click(sheet.getByRole("button", { name: /Поднять выше: Азиз Админ/ }));
    fireEvent.click(sheet.getByRole("button", { name: "Отправить на согласование" }));

    await waitFor(() => {
      expect(sent()).toEqual([["/api/v1/letters/l1/send", { approver_ids: ["u2", "u1"] }]]);
    });
  });

  it("shows no actions to a reader and links the application only where it opens", async () => {
    show(incoming, "admin");

    expect(await screen.findByText("APP-000001 · Интенсивный сад")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Интенсивный сад/ })).toBeNull();
    expect(screen.getByText(/ждёт резолюции члена правления/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("drafts a reply and opens it, without application templates when there is none", async () => {
    show({ ...incoming, application: null, can_reply: true }, "analyst");

    fireEvent.click(await screen.findByRole("button", { name: "Подготовить ответ" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Ответ на письмо" }));
    expect(sheet.queryByLabelText("Состояние заявки")).toBeNull();
    fireEvent.click(sheet.getByLabelText("Пустой лист"));
    fireEvent.click(sheet.getByRole("button", { name: "Создать черновик" }));

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/analyst/letters/l1");
    });
    expect(sent()).toEqual([["/api/v1/letters/l1/reply", { template: "blank" }]]);
  });
});
