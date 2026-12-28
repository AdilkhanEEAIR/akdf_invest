import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DecisionQueue } from "./decision-queue";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/ru/board/queue",
}));

const fetchMock = vi.fn<typeof fetch>();

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function item(id: string, title: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    number: `APP-${id}`,
    title,
    status: "committee",
    organization_name: "ОсОО «Тест»",
    sector_id: null,
    requested_amount: 100_000,
    assigned_analyst_id: null,
    assigned_analyst_name: null,
    rule_overall: "eligible",
    submitted_at: "2026-11-20T10:00:00Z",
    decision_due_at: "2027-01-20T10:00:00Z",
    created_at: "2026-11-20T09:00:00Z",
    ...extra,
  };
}

let scored = true;

function serve(queue: { waiting?: unknown[]; voted?: unknown[]; decided?: unknown[] }) {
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
    if (url.endsWith("/risk-score")) {
      return Promise.resolve(
        scored
          ? Response.json({
              id: "k1",
              application_id: "a4",
              score: 0.14,
              band: "low",
              base_value: 0,
              contributions: [],
              features: {},
              model_version: "v1",
              created_at: "2026-12-01T10:00:00Z",
            })
          : Response.json(
              { error: { code: "resource.not_found", message: "not found", details: [] } },
              { status: 404 },
            ),
      );
    }
    if (url.includes("/references/")) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    return Promise.resolve(Response.json({ waiting: [], voted: [], decided: [], ...queue }));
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
  scored = true;
  vi.unstubAllGlobals();
});

describe("DecisionQueue", () => {
  it("separates my votes from the votes of others and recent decisions", async () => {
    serve({
      waiting: [
        item("1", "Гостевой комплекс", {
          voting: { voted: 2, members: 5, can_vote: true, my_vote: null },
        }),
        item("4", "Оптовый склад", {
          voting: { voted: 0, members: 5, can_vote: true, my_vote: null },
        }),
      ],
      voted: [
        item("2", "Склад", { voting: { voted: 1, members: 5, can_vote: false, my_vote: "for" } }),
      ],
      decided: [item("3", "Сад", { status: "approved" })],
    });
    renderQueue();

    const mine = await screen.findByRole("region", { name: /Ждут моего голоса/ });
    const [first, second] = within(mine).getAllByRole("listitem");
    const row = within(first ?? document.body);
    expect(row.getByRole("link", { name: "Гостевой комплекс" }).getAttribute("href")).toBe(
      "/ru/board/applications/1",
    );
    expect(row.getByText("Проголосовали 2 из 5")).toBeTruthy();
    expect(await row.findByText("Аналитик: одобрить с условиями")).toBeTruthy();
    expect(await row.findByText("Риск низкий, 14%")).toBeTruthy();
    expect(row.getByText("Решение до 20 янв.")).toBeTruthy();
    expect(
      row
        .getByRole("link", { name: "Рассмотреть: Гостевой комплекс" })
        .getAttribute("data-variant"),
    ).toBeNull();
    expect(row.getByRole("link", { name: "Рассмотреть: Гостевой комплекс" }).className).toContain(
      "bg-brand",
    );
    expect(
      within(second ?? document.body).getByRole("link", { name: "Рассмотреть: Оптовый склад" })
        .className,
    ).not.toContain("bg-brand ");
    const others = screen.getByRole("region", { name: /Ждём остальных/ });
    expect(within(others).getByRole("link", { name: "Открыть: Склад" })).toBeTruthy();
    const decided = screen.getByRole("region", { name: /Решены за 30 дней/ });
    expect(within(decided).getByText("Одобрена")).toBeTruthy();
    expect(within(decided).getByRole("link", { name: "Сад" })).toBeTruthy();
  });

  it("uses the stage deadline and says when the risk is not scored", async () => {
    scored = false;
    serve({
      waiting: [
        item("1", "Срочная", {
          current_stage: {
            code: "committee",
            name: "Комитет",
            position: 4,
            total: 4,
            due_at: "2020-01-01T10:00:00Z",
            is_overdue: true,
            is_paused: false,
          },
        }),
      ],
    });
    renderQueue();

    expect(await screen.findByText(/^Просрочен на/)).toBeTruthy();
    expect(await screen.findByText("Риск не оценён")).toBeTruthy();
    expect(screen.getByText("Ждёт решения")).toBeTruthy();
  });

  it("shows only the other groups when nothing waits for me", async () => {
    serve({ voted: [item("2", "Склад")] });
    renderQueue();

    expect(await screen.findByRole("region", { name: /Ждём остальных/ })).toBeTruthy();
    expect(screen.queryByRole("region", { name: /Ждут моего голоса/ })).toBeNull();
    expect(screen.queryByRole("region", { name: /Решены/ })).toBeNull();
  });

  it("says when nothing awaits a decision", async () => {
    serve({});
    renderQueue();

    expect(await screen.findByText("Сейчас от вас ничего не ждут")).toBeTruthy();
  });
});
