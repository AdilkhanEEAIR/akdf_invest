import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sessionKeys } from "@/entities/session";
import { notificationHref } from "../lib/link";
import { NotificationsBell } from "./notifications-bell";

const push = vi.fn();
const fetchMock = vi.fn<typeof fetch>();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/applicant",
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

const page = {
  items: [
    {
      id: "n1",
      type: "application.info_requested",
      application_id: "a1",
      params: { number: "APP-000001", title: "Проект" },
      is_read: false,
      created_at: "2026-12-12T10:00:00Z",
    },
  ],
  page: 1,
  page_size: 10,
  total: 1,
  unread_total: 1,
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((_input, init) =>
    Promise.resolve(
      init?.method === "POST" ? new Response(null, { status: 204 }) : Response.json(page),
    ),
  );
});

afterEach(() => {
  fetchMock.mockReset();
  push.mockReset();
  vi.unstubAllGlobals();
});

describe("NotificationsBell", () => {
  it("shows the unread count and opens the application", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(sessionKeys.current(), {
      user: {
        id: "u1",
        email: "owner@example.test",
        full_name: "Асель",
        role: "applicant",
        organization_id: "o1",
        locale: "ru",
        is_active: true,
      },
    });
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={queryClient}>
          <NotificationsBell />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Уведомления, непрочитанных: 1" }));
    fireEvent.click(
      screen.getByRole("button", { name: /По заявке APP-000001 запрошено уточнение/ }),
    );

    expect(push).toHaveBeenCalledWith("/ru/applicant/applications/a1");
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([input]) => urlOf(input).endsWith("/notifications/n1/read")),
      ).toBe(true);
    });
  });

  it("links each role to its own card", () => {
    expect(notificationHref("analyst", "a1")).toBe("/analyst/applications/a1");
    expect(notificationHref("board", "a1")).toBe("/board/applications/a1");
    expect(notificationHref("admin", "a1")).toBeNull();
    expect(notificationHref("applicant", null)).toBeNull();
    expect(notificationHref("applicant", null, "question.answered")).toBe("/applicant/questions");
    expect(
      notificationHref("expert", "a1", "contract.approval_requested", { project_id: "p1" }),
    ).toBe("/expert/contracts");
    expect(notificationHref("analyst", "a1", "contract.returned", { project_id: "p1" })).toBe(
      "/analyst/portfolio/p1?tab=contracts",
    );
    expect(notificationHref("applicant", "a1", "contract.approved", { project_id: "p1" })).toBe(
      "/applicant/projects/p1",
    );
  });
});
