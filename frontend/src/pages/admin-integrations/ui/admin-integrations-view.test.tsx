import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { AdminIntegrationsView } from "./admin-integrations-view";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/admin",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

const systems = {
  items: [
    {
      system: "company_registry",
      is_enabled: true,
      simulated: true,
      last_at: "2026-12-27T05:00:00Z",
      last_outcome: "ok",
    },
    {
      system: "accounting",
      is_enabled: false,
      simulated: true,
      last_at: null,
      last_outcome: null,
    },
  ],
};
const journal = {
  items: [
    {
      id: "e1",
      system: "company_registry",
      operation: "request",
      outcome: "ok",
      simulated: true,
      requested_by: "Айбек Аналитик",
      duration_ms: 1,
      created_at: "2026-12-27T05:00:00Z",
    },
  ],
  page: 1,
  page_size: 20,
  total: 1,
};
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.includes("/api-keys")) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    return Promise.resolve(Response.json(url.includes("/exchanges") ? journal : systems));
  });
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <AdminIntegrationsView />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function sent(): unknown[] {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "PUT" || init?.method === "POST")
    .map(([url, init]) => [
      url instanceof Request ? url.url : url.toString(),
      typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : null,
    ]);
}

describe("AdminIntegrationsView", () => {
  it("asks before turning a system off", async () => {
    fireEvent.click(
      await screen.findByRole("switch", { name: "Работает: Реестр юридических лиц" }),
    );
    const dialog = within(await screen.findByRole("alertdialog"));
    expect(dialog.getByText(/не смогут запросить статус компании/)).toBeTruthy();
    expect(sent()).toEqual([]);
    fireEvent.click(dialog.getByRole("button", { name: "Отключить" }));

    await waitFor(() => {
      expect(sent()).toEqual([
        ["/api/v1/admin/integrations/company_registry", { is_enabled: false }],
      ]);
    });
  });

  it("tests only systems that are on and shows the journal", async () => {
    const off = await screen.findByRole("button", { name: "Проверить связь: Бухгалтерия 1С" });
    expect((off as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Проверить связь: Реестр юридических лиц" }),
    );

    await waitFor(() => {
      expect(sent()).toEqual([["/api/v1/admin/integrations/company_registry/check", null]]);
    });
    expect(await screen.findByText("Запрос по заявке")).toBeTruthy();
    expect(screen.getByText("Айбек Аналитик")).toBeTruthy();
  });
});
