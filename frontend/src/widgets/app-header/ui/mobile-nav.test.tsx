import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sessionKeys } from "@/entities/session";
import { MobileNav } from "./mobile-nav";

const replace = vi.fn();
const fetchMock = vi.fn<typeof fetch>();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/pipeline",
  useRouter: () => ({ push: vi.fn(), replace, prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
});

describe("MobileNav", () => {
  it("starts with the user and closes when signing out", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const queryClient = new QueryClient();
    queryClient.setQueryData(sessionKeys.current(), {
      user: {
        id: "u2",
        email: "analyst1@example.test",
        full_name: "Айбек Аналитиков",
        role: "analyst",
        organization_id: null,
        locale: "ru",
        is_active: true,
      },
    });
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={queryClient}>
          <MobileNav />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Открыть меню" }));

    expect(await screen.findByText("Айбек Аналитиков")).toBeTruthy();
    expect(screen.getByText("Аналитик")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Мой кабинет" }).getAttribute("href")).toBe(
      "/ru/analyst/pipeline",
    );
    fireEvent.click(screen.getByRole("button", { name: "Выйти" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/ru/login");
    });
  });
});
