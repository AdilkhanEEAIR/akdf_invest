import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DecisionQueue } from "./decision-queue";

const fetchMock = vi.fn<typeof fetch>();

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function serve(items: unknown[]) {
  fetchMock.mockImplementation((input) => {
    const url = urlOf(input);
    if (url.endsWith("/conclusion")) {
      return Promise.resolve(
        Response.json({
          application_id: "a4",
          author_id: "u2",
          recommendation: "approve_with_conditions",
          summary: "s",
          strengths: null,
          risks: null,
          conditions: "c",
          updated_at: "2026-12-01T10:00:00Z",
        }),
      );
    }
    if (url.includes("/references/")) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    return Promise.resolve(Response.json({ items, page: 1, page_size: 50, total: items.length }));
  });
}

function renderQueue() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <DecisionQueue />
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

describe("DecisionQueue", () => {
  it("lists committee applications by deadline with the recommendation", async () => {
    serve([
      {
        id: "a4",
        number: "APP-000004",
        title: "Гостевой комплекс",
        status: "committee",
        organization_name: "ОсОО «Иссык-Куль Тур»",
        sector_id: null,
        requested_amount: 450_000,
        assigned_analyst_id: "u2",
        assigned_analyst_name: "Аналитик",
        rule_overall: "eligible",
        submitted_at: "2026-11-20T10:00:00Z",
        decision_due_at: "2027-01-20T10:00:00Z",
        created_at: "2026-11-20T09:00:00Z",
      },
    ]);
    renderQueue();

    expect(
      (await screen.findByRole("link", { name: "APP-000004 · Гостевой комплекс" })).getAttribute(
        "href",
      ),
    ).toBe("/ru/board/applications/a4");
    expect(await screen.findByText("Одобрить с условиями")).toBeTruthy();
    const list = fetchMock.mock.calls
      .map(([input]) => urlOf(input))
      .find((url) => url.includes("/applications?"));
    expect(list).toContain("status=committee");
    expect(list).toContain("sort=decision_due_at");
  });

  it("puts applications due within a week above the rest", async () => {
    const day = 24 * 60 * 60 * 1000;
    const base = {
      status: "committee",
      organization_name: "ОсОО «Тест»",
      sector_id: null,
      requested_amount: 100_000,
      assigned_analyst_id: null,
      assigned_analyst_name: null,
      rule_overall: "eligible",
      submitted_at: "2026-11-20T10:00:00Z",
      created_at: "2026-11-20T09:00:00Z",
    };
    serve([
      {
        ...base,
        id: "u1",
        number: "APP-000010",
        title: "Срочная",
        decision_due_at: new Date(Date.now() + 2 * day).toISOString(),
      },
      {
        ...base,
        id: "l1",
        number: "APP-000011",
        title: "Плановая",
        decision_due_at: new Date(Date.now() + 60 * day).toISOString(),
      },
    ]);
    renderQueue();

    const urgent = await screen.findByRole("region", { name: /Срочно/ });
    expect(within(urgent).getByRole("link", { name: "APP-000010 · Срочная" })).toBeTruthy();
    expect(within(urgent).queryByRole("link", { name: "APP-000011 · Плановая" })).toBeNull();
    expect(
      within(screen.getByRole("region", { name: "Остальные" })).getByRole("link", {
        name: "APP-000011 · Плановая",
      }),
    ).toBeTruthy();
  });

  it("hides the group title when there is nothing urgent", async () => {
    serve([
      {
        id: "l2",
        number: "APP-000012",
        title: "Плановая",
        status: "committee",
        organization_name: "ОсОО «Тест»",
        sector_id: null,
        requested_amount: 100_000,
        assigned_analyst_id: null,
        assigned_analyst_name: null,
        rule_overall: "eligible",
        submitted_at: "2026-11-20T10:00:00Z",
        decision_due_at: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
        created_at: "2026-11-20T09:00:00Z",
      },
    ]);
    renderQueue();

    const rest = await screen.findByRole("region", { name: "Остальные" });
    expect(within(rest).getByRole("heading", { name: "Остальные" }).className).toContain("sr-only");
  });

  it("says when nothing awaits a decision", async () => {
    serve([]);
    renderQueue();

    expect(await screen.findByText("Заявок на решение нет")).toBeTruthy();
  });
});
