import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BoardQueueView } from "./board-queue-view";

const fetchMock = vi.fn<typeof fetch>();

function item(id: string, due: string, voting: boolean) {
  return {
    id,
    number: `APP-${id}`,
    title: `Проект ${id}`,
    status: "committee",
    organization_name: "ОсОО «Тест»",
    sector_id: null,
    requested_amount: 100_000,
    assigned_analyst_id: null,
    assigned_analyst_name: null,
    rule_overall: "eligible",
    submitted_at: "2026-11-20T10:00:00Z",
    decision_due_at: "2099-03-20T10:00:00Z",
    created_at: "2026-11-20T09:00:00Z",
    current_stage: {
      code: "committee",
      name: "Комитет",
      position: 4,
      total: 4,
      due_at: due,
      is_overdue: false,
      is_paused: false,
    },
    voting: voting ? { voted: 0, members: 5, can_vote: true, my_vote: null } : null,
  };
}

function serve(waiting: unknown[]) {
  fetchMock.mockImplementation((input) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.endsWith("/queue")) {
      return Promise.resolve(Response.json({ waiting, voted: [], decided: [] }));
    }
    if (url.includes("/references/")) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    return Promise.resolve(
      Response.json(
        { error: { code: "resource.not_found", message: "not found", details: [] } },
        { status: 404 },
      ),
    );
  });
}

function renderView() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <BoardQueueView />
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

describe("BoardQueueView", () => {
  it("counts the votes that wait for me and names the nearest deadline", async () => {
    serve([item("1", "2099-01-15T10:00:00Z", true), item("2", "2099-01-05T10:00:00Z", true)]);
    renderView();

    expect(
      await screen.findByText("2 заявки ждут вашего голоса, ближайший срок 5 января"),
    ).toBeTruthy();
  });

  it("speaks of a decision when one person decides and of calm when nothing waits", async () => {
    serve([item("1", "2099-01-15T10:00:00Z", false)]);
    const { unmount } = render(
      <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
        <QueryClientProvider client={new QueryClient()}>
          <BoardQueueView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );
    expect(await screen.findByText(/^1 заявка ждёт решения, ближайший срок/)).toBeTruthy();
    unmount();

    serve([]);
    renderView();
    expect((await screen.findAllByText("Сейчас от вас ничего не ждут")).length).toBe(2);
  });
});
