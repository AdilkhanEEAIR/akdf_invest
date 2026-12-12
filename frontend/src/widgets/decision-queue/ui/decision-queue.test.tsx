import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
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

  it("says when nothing awaits a decision", async () => {
    serve([]);
    renderQueue();

    expect(await screen.findByText("Заявок на решение нет")).toBeTruthy();
  });
});
