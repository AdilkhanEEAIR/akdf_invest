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
            actor_name: "Айбек Аналитиков",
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

    expect(await screen.findByText("auth.login_failed")).toBeTruthy();
    expect(screen.getByText("Гость")).toBeTruthy();
    expect(screen.getByText("Айбек Аналитиков")).toBeTruthy();
    expect(screen.getByText('{"overall":"eligible"}')).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Действие, например auth.login"), {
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
});
