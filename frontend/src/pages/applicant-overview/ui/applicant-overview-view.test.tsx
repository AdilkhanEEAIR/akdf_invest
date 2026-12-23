import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicantOverviewView } from "./applicant-overview-view";

const push = vi.fn();
const fetchMock = vi.fn<typeof fetch>();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/applicant",
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

function item(overrides: Record<string, unknown>) {
  return {
    id: "a1",
    number: null,
    title: null,
    status: "draft",
    organization_name: null,
    sector_id: null,
    requested_amount: null,
    assigned_analyst_id: null,
    assigned_analyst_name: null,
    rule_overall: null,
    submitted_at: null,
    decision_due_at: null,
    created_at: "2026-12-12T10:00:00Z",
    ...overrides,
  };
}

function page(items: unknown[]) {
  return { items, page: 1, page_size: 50, total: items.length };
}

function renderView() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ApplicantOverviewView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  push.mockReset();
  vi.unstubAllGlobals();
});

describe("ApplicantOverviewView", () => {
  it("offers to create the first application and opens it in the wizard", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json(page([])))
      .mockResolvedValueOnce(Response.json({ id: "new-1" }, { status: 201 }));
    renderView();

    expect(await screen.findByText("Заявок пока нет")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Новая заявка" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("POST");
  });

  it("says what to do next for every application", async () => {
    const list = page([
      item({ id: "d1", title: "Черновик теплицы" }),
      item({
        id: "s1",
        number: "APP-000001",
        title: "Малая ГЭС",
        status: "in_review",
        requested_amount: 450_000,
        submitted_at: "2026-12-12T10:00:00Z",
        decision_due_at: "2027-02-12T10:00:00Z",
        current_stage: {
          code: null,
          name: "Концепция",
          position: 2,
          total: 4,
          due_at: null,
          is_overdue: null,
          is_paused: null,
        },
      }),
      item({ id: "q1", number: "APP-000002", title: "Сушка фруктов", status: "info_requested" }),
      item({ id: "f1", number: "APP-000003", title: "Цех упаковки", status: "approved" }),
    ]);
    const requests = {
      items: [
        {
          id: "r1",
          application_id: "q1",
          message: "Пришлите договоры с покупателями",
          due_at: "2026-12-28T23:59:59Z",
          status: "open",
          response_message: null,
          responded_at: null,
          created_at: "2026-12-20T10:00:00Z",
        },
      ],
    };
    fetchMock.mockImplementation((input) => {
      const url = input instanceof Request ? input.url : input.toString();
      return Promise.resolve(Response.json(url.includes("/info-requests") ? requests : list));
    });
    renderView();

    const answer = await screen.findByRole("region", { name: "Нужен ваш ответ" });
    expect(await within(answer).findByText("Пришлите договоры с покупателями")).toBeTruthy();
    expect(within(answer).getByText("Ответить до 28 декабря")).toBeTruthy();
    expect(
      within(answer).getByRole("link", { name: "Ответить: Сушка фруктов" }).getAttribute("href"),
    ).toBe("/ru/applicant/applications/q1#info-response");
    expect(screen.getByText("Нужен ваш ответ по 1 заявке")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Новая заявка" }).getAttribute("data-variant")).toBe(
      "outline",
    );

    const active = within(screen.getByRole("region", { name: "Заявки в работе" }));
    expect(active.getAllByRole("listitem")).toHaveLength(3);
    expect(active.getByText("Продолжить заполнение")).toBeTruthy();
    expect(active.getByText("Делать ничего не нужно, заявку изучает аналитик")).toBeTruthy();
    expect(active.getByText("Этап 2 из 4: Концепция")).toBeTruthy();
    expect(active.getAllByText("решение до 12 февр.").length).toBeGreaterThan(0);
    expect(active.getByRole("link", { name: "Черновик теплицы" }).getAttribute("href")).toBe(
      "/ru/applicant/applications/d1/edit",
    );
    const finished = within(screen.getByRole("region", { name: "Завершённые" }));
    expect(finished.getByRole("link", { name: "Цех упаковки" })).toBeTruthy();
    expect(finished.getByText("Посмотреть решение")).toBeTruthy();
  });

  it("says that nothing is expected when every application is with the fund", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(page([item({ id: "s1", title: "Малая ГЭС", status: "committee" })])),
    );
    renderView();

    expect(await screen.findByText("Сейчас от вас ничего не ждут")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Нужен ваш ответ" })).toBeNull();
  });
});
