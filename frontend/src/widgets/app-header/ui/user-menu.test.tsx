import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { replaceSession, sessionKeys, type AuthUserResponse } from "@/entities/session";
import { UserMenu } from "./user-menu";

const replace = vi.fn();
const fetchMock = vi.fn<typeof fetch>();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/applicant",
  useRouter: () => ({ push: vi.fn(), replace, prefetch: vi.fn() }),
}));

const analyst: AuthUserResponse = {
  user: {
    id: "u2",
    email: "analyst1@example.test",
    full_name: "Айбек Аналитиков",
    role: "analyst",
    organization_id: null,
    locale: "ru",
    is_active: true,
  },
};

function renderMenu(session: AuthUserResponse | null) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(sessionKeys.current(), session);
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={queryClient}>
        <UserMenu />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return queryClient;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
});

function openMenu(name: RegExp) {
  fireEvent.keyDown(screen.getByRole("button", { name }), { key: "Enter" });
}

describe("UserMenu", () => {
  it("offers to sign in without a session", () => {
    renderMenu(null);

    expect(screen.getByRole("link", { name: "Войти" }).getAttribute("href")).toBe("/ru/login");
  });

  it("shows the name and the role and signs out from the menu", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    renderMenu({
      user: { ...analyst.user, id: "u1", full_name: "Асель", role: "applicant" },
      organization: { id: "o1", legal_name: "ОсОО «Ала-Тоо Агро»", inn: "01234567890123" },
    });

    expect(screen.getByText("Асель")).toBeTruthy();
    expect(screen.getByText("Заявитель · ОсОО «Ала-Тоо Агро»")).toBeTruthy();
    openMenu(/^Асель/);
    expect(await screen.findByRole("menuitem", { name: "Профиль" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Мой кабинет" })).toBeTruthy();
    fireEvent.click(screen.getByRole("menuitem", { name: "Выйти" }));

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/ru/login");
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain("/api/v1/auth/logout");
  });

  it("forgets the previous user right after sign-out", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const queryClient = renderMenu(analyst);
    queryClient.setQueryData(["applications", "list"], { items: ["чужая заявка"] });

    expect(screen.getByText("Аналитик")).toBeTruthy();
    openMenu(/^Айбек Аналитиков/);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Выйти" }));

    expect(await screen.findByRole("link", { name: "Войти" })).toBeTruthy();
    expect(screen.queryByText("Айбек Аналитиков")).toBeNull();
    expect(queryClient.getQueryData(["applications", "list"])).toBeUndefined();
  });

  it("shows the new user after signing in as someone else", async () => {
    const queryClient = renderMenu(analyst);

    replaceSession(queryClient, {
      user: { ...analyst.user, id: "u3", full_name: "Асель", role: "board" },
    });

    expect(await screen.findByText("Асель")).toBeTruthy();
    expect(screen.getByText("Член правления")).toBeTruthy();
    expect(screen.queryByText("Айбек Аналитиков")).toBeNull();
  });
});
