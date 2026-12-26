import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { LetterRegisterView } from "./letter-register-view";

const letter = {
  id: "l1",
  direction: "incoming",
  number: "IN-2026-0001",
  registered_on: "2026-12-20",
  counterparty: "Министерство экономики",
  subject: "О поддержке предприятий",
  status: "in_work",
  due_on: "2026-12-24",
  is_overdue: true,
  created_at: "2026-12-20T04:00:00Z",
};
const report = {
  date_from: "2026-01-01",
  date_to: "2026-12-27",
  received: 4,
  unresolved: 1,
  in_work: 1,
  filed: 1,
  done_on_time: 1,
  done_late: 0,
  overdue: 1,
  sent: 1,
  people: [{ name: "Нургуль Аналитикова", total: 2, on_time: 1, late: 0, overdue: 1 }],
};
const fetchMock = vi.fn<typeof fetch>();
const push = vi.hoisted(() => vi.fn());

vi.mock("@/shared/i18n", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ push }),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) => {
    const url = new URL(input instanceof Request ? input.url : input.toString(), "http://x");
    if (url.pathname.endsWith("/execution")) {
      return Promise.resolve(Response.json(report));
    }
    const empty = url.searchParams.get("direction") === "outgoing" || url.searchParams.has("q");
    return Promise.resolve(
      Response.json({
        items: empty ? [] : [letter],
        page: 1,
        page_size: 20,
        total: empty ? 0 : 1,
        waiting: 2,
      }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function show(area: "board" | "analyst" = "board") {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <LetterRegisterView area={area} />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const asked = () =>
  fetchMock.mock.calls.map(([input]) => (input instanceof Request ? input.url : input.toString()));

describe("LetterRegisterView", () => {
  it("shows the number, the late date in words and the legal boundary", async () => {
    show();

    const link = await screen.findByRole("link", { name: "О поддержке предприятий" });
    expect(link.getAttribute("href")).toBe("/ru/board/letters/l1");
    expect(screen.getByText("IN-2026-0001")).toBeTruthy();
    expect(screen.getByText(/просрочено/)).toBeTruthy();
    expect(await screen.findByText("Вас ждут 2 письма")).toBeTruthy();
    expect(screen.getByText(/юридической силы у документов нет/)).toBeTruthy();
  });

  it("asks the server for the chosen filters", async () => {
    show();
    await screen.findByText("IN-2026-0001");

    fireEvent.click(screen.getByRole("button", { name: "Просроченные" }));
    fireEvent.change(screen.getByLabelText("Состояние"), { target: { value: "in_work" } });

    await waitFor(() => {
      expect(asked()).toContain(
        "/api/v1/letters?direction=incoming&status=in_work&overdue=true&page=1",
      );
    });
  });

  it("tells an empty search from an empty register", async () => {
    show();
    fireEvent.change(await screen.findByLabelText("Номер, адресат или тема"), {
      target: { value: "0077" },
    });
    expect(await screen.findByText("Таких писем нет")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Исходящие" }));
    expect(await screen.findByText("Исходящих писем пока нет")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Просроченные" })).toBeNull();
  });

  it("checks the form before registering", async () => {
    show("analyst");

    fireEvent.click(await screen.findByRole("button", { name: "Зарегистрировать" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Регистрация письма" }));
    fireEvent.click(sheet.getByRole("button", { name: "Зарегистрировать" }));

    expect(sheet.getByText("Напишите тему")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
  });

  it("does not offer registration to the board", async () => {
    show();
    await screen.findByText("IN-2026-0001");
    expect(screen.queryByRole("button", { name: "Зарегистрировать" })).toBeNull();
  });

  it("leads from the overdue figure to the same letters in the register", async () => {
    show();
    fireEvent.click(await screen.findByRole("tab", { name: "Исполнение" }));

    expect(await screen.findByText("Просрочено сейчас: 1 письмо")).toBeTruthy();
    expect(screen.getByRole("rowheader", { name: "Нургуль Аналитикова" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Показать в журнале" }));

    await waitFor(() => {
      expect(asked()).toContain("/api/v1/letters?direction=incoming&overdue=true&page=1");
    });
    expect(screen.getByRole("button", { name: "Просроченные" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });
});
