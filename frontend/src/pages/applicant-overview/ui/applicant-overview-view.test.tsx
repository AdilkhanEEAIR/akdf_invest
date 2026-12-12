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

  it("lists applications with status, dates and the answer block", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        page([
          item({ id: "d1", title: "Черновик теплицы" }),
          item({
            id: "s1",
            number: "APP-000001",
            title: "Малая ГЭС",
            status: "in_review",
            submitted_at: "2026-12-12T10:00:00Z",
            decision_due_at: "2027-02-12T10:00:00Z",
          }),
          item({
            id: "q1",
            number: "APP-000002",
            title: "Сушка фруктов",
            status: "info_requested",
          }),
        ]),
      ),
    );
    renderView();

    const answer = await screen.findByRole("region", { name: "Требуется ответ" });
    expect(within(answer).getByText("APP-000002 · Сушка фруктов")).toBeTruthy();
    expect(screen.getByText("Все заявки: 3")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Черновик · Черновик теплицы" }).getAttribute("href"),
    ).toBe("/ru/applicant/applications/d1/edit");
    expect(screen.getByRole("link", { name: "APP-000001 · Малая ГЭС" }).getAttribute("href")).toBe(
      "/ru/applicant/applications/s1",
    );
    expect(screen.getByText("12 февр. 2027 г.")).toBeTruthy();
    expect(screen.getAllByText("На рассмотрении")).toHaveLength(1);
  });
});
