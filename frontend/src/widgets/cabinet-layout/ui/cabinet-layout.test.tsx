import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthUserResponse, UserRole } from "@/entities/session";
import { getServerSession } from "../api/server-session";
import { CabinetLayout } from "./cabinet-layout";

vi.mock("../api/server-session", () => ({ getServerSession: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: () => Promise.resolve((key: string) => `shared.states.${key}`),
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/pipeline",
}));

function sessionFor(role: UserRole): AuthUserResponse {
  return {
    user: {
      id: "u1",
      email: "user@example.test",
      full_name: "Пользователь",
      role,
      organization_id: null,
      locale: "ru",
      is_active: true,
    },
  };
}

function renderInRussian(ui: ReactNode, client = new QueryClient()) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(getServerSession).mockReset();
});

describe("CabinetLayout", () => {
  it("shows the cabinet of the matching role", async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor("analyst"));

    renderInRussian(
      await CabinetLayout({ role: "analyst", locale: "ru", children: <p>Содержимое</p> }),
    );

    expect(screen.getByText("Содержимое")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Разделы кабинета" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Доска заявок" }).getAttribute("href")).toBe(
      "/ru/analyst/pipeline",
    );
  });

  it("shows no access and a link home for another role", async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor("applicant"));

    renderInRussian(
      await CabinetLayout({ role: "analyst", locale: "ru", children: <p>Содержимое</p> }),
    );

    expect(screen.getByRole("heading", { name: "Нет доступа" })).toBeTruthy();
    expect(screen.queryByText("Содержимое")).toBeNull();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/ru/applicant");
  });

  it("sends a visitor without a session to the login page", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null);

    await expect(
      CabinetLayout({ role: "analyst", locale: "ru", children: <p>Содержимое</p> }),
    ).rejects.toMatchObject({ digest: expect.stringContaining("/ru/login") as unknown });
  });

  it("counts the applications that wait for this board member", async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor("board"));
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } },
    });
    client.setQueryData(["applications", "list", "queue"], {
      waiting: [{ id: "a1" }, { id: "a2" }],
      voted: [{ id: "a3" }],
      decided: [],
    });

    renderInRussian(
      await CabinetLayout({ role: "board", locale: "ru", children: <p>Содержимое</p> }),
      client,
    );

    expect(screen.getByRole("link", { name: /Ждут вашего решения: 2/ })).toBeTruthy();
  });
});
