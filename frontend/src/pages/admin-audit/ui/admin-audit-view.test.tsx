import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminAuditView } from "./admin-audit-view";

const fetchMock = vi.fn<typeof fetch>();
const urls: string[] = [];

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) => {
    urls.push(urlOf(input));
    return Promise.resolve(
      Response.json({
        items: [
          {
            id: "e1",
            created_at: "2026-12-13T09:00:00Z",
            actor_id: null,
            actor_name: null,
            actor_role: "guest",
            action: "auth.login_failed",
            entity_type: "user",
            entity_id: null,
            request_id: "4f2c",
            ip_address: "127.0.0.1",
            details: {},
          },
          {
            id: "e2",
            created_at: "2026-12-13T09:01:00Z",
            actor_id: "u1",
            actor_name: "Айбек Аналитик",
            actor_role: "analyst",
            action: "rules.reevaluated",
            entity_type: "application",
            entity_id: "a1",
            request_id: "9b1d",
            ip_address: null,
            details: { overall: "eligible" },
          },
        ],
        page: 1,
        page_size: 25,
        total: 2,
      }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  urls.length = 0;
  vi.unstubAllGlobals();
});

describe("AdminAuditView", () => {
  it("lists actions with request ids and filters them", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <AdminAuditView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const guest = (await screen.findByText("Гость")).closest("p");
    expect(guest?.textContent).toBe("Гость: неудачная попытка входа");
    expect(screen.getByRole("heading", { name: "13 декабря 2026 г." })).toBeTruthy();
    expect(screen.queryByText("rules.reevaluated")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Подробности: Айбек Аналитик, повторная проверка по правилам",
      }),
    );
    expect(screen.getByText("rules.reevaluated")).toBeTruthy();
    expect(screen.getByText("application a1")).toBeTruthy();
    expect(screen.getByText("9b1d")).toBeTruthy();
    expect(screen.getByText("eligible")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Айбек Аналитик" }));
    await waitFor(() => {
      expect(urls.some((url) => url.includes("actor_id=u1"))).toBe(true);
    });
    fireEvent.click(screen.getByRole("button", { name: "Убрать фильтр: Айбек Аналитик" }));
    fireEvent.change(screen.getByLabelText("Действие"), {
      target: { value: "decision.made" },
    });
    fireEvent.change(screen.getByLabelText("С даты"), { target: { value: "2026-12-01" } });

    await waitFor(() => {
      expect(
        urls.some(
          (url) => url.includes("action=decision.made") && url.includes("date_from=2026-12-01"),
        ),
      ).toBe(true);
    });
  });

  it("folds repeated sign-ins into one row", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json({
          items: ["auth.logout", "auth.login", "auth.login", "decision.made"].map(
            (action, index) => ({
              id: `r${String(index)}`,
              created_at: `2026-12-13T09:0${String(9 - index)}:00Z`,
              actor_id: "u1",
              actor_name: "Айбек Аналитик",
              actor_role: "analyst",
              action,
              entity_type: "user",
              entity_id: null,
              request_id: null,
              ip_address: null,
              details: {},
            }),
          ),
          page: 1,
          page_size: 25,
          total: 4,
        }),
      ),
    );
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <AdminAuditView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const run = await screen.findByRole("button", {
      name: "Показать записи: входы и выходы, 3",
    });
    expect(screen.getAllByRole("button", { name: /^Подробности:/ })).toHaveLength(1);
    fireEvent.click(run);
    expect(screen.getAllByRole("button", { name: /^Подробности:/ })).toHaveLength(4);
  });
});
