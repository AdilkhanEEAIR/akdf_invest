import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthUserResponse, UserRole } from "@/entities/session";
import { closeAssistant, useAssistantOpen } from "@/features/assistant-chat";
import { TooltipProvider } from "@/shared/ui";
import { getNavMode } from "../api/nav-mode-cookie";
import { getServerSession } from "../api/server-session";
import { CabinetLayout } from "./cabinet-layout";

let pathname = "/ru/analyst/pipeline";

vi.mock("../api/server-session", () => ({ getServerSession: vi.fn() }));
vi.mock("../api/nav-mode-cookie", () => ({ getNavMode: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getTranslations: () => Promise.resolve((key: string) => `shared.states.${key}`),
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => pathname,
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
      <QueryClientProvider client={client}>
        <TooltipProvider>{ui}</TooltipProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(getServerSession).mockReset();
  vi.mocked(getNavMode).mockResolvedValue("wide");
  closeAssistant();
  pathname = "/ru/analyst/pipeline";
});

describe("CabinetLayout", () => {
  it("keeps the cabinet closed until the required step is connected", async () => {
    vi.mocked(getServerSession).mockResolvedValue({
      ...sessionFor("analyst"),
      second_step_required: true,
    });

    await expect(
      CabinetLayout({ role: "analyst", locale: "ru", children: <p>Содержимое</p> }),
    ).rejects.toThrow("NEXT_REDIRECT");
  });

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

  it.each([
    ["analyst", "/ru/analyst/applications/a1", "Доска заявок"],
    ["analyst", "/ru/analyst/applications", "Список заявок"],
    ["board", "/ru/board/applications/a1", "Очередь на решение"],
    ["applicant", "/ru/applicant/questions", "Мои заявки"],
    ["applicant", "/ru/applicant/applications/a1", "Мои заявки"],
    ["applicant", "/ru/applicant/applications/a1/edit", "Мои заявки"],
    ["applicant", "/ru/applicant/company", "Профиль компании"],
  ] as const)("marks the section that the breadcrumbs lead to: %s %s", async (role, path, name) => {
    pathname = path;
    vi.mocked(getServerSession).mockResolvedValue(sessionFor(role));
    renderInRussian(await CabinetLayout({ role, locale: "ru", children: <p>Содержимое</p> }));

    const marked = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(marked.map((link) => link.textContent)).toEqual([name]);
  });

  it("collapses the menu, keeps the names for readers and remembers the choice", async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor("analyst"));
    renderInRussian(
      await CabinetLayout({ role: "analyst", locale: "ru", children: <p>Содержимое</p> }),
    );

    fireEvent.click(screen.getByRole("button", { name: /Свернуть меню/ }));

    expect(document.querySelector("aside")?.getAttribute("data-nav")).toBe("narrow");
    expect(document.cookie).toContain("cabinet-nav=narrow");
    expect(screen.getByRole("link", { name: "Доска заявок" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Развернуть меню/ }));

    expect(document.querySelector("aside")?.getAttribute("data-nav")).toBe("wide");
  });

  it("opens the assistant from the menu", async () => {
    function State() {
      return <output>{useAssistantOpen() ? "открыт" : "закрыт"}</output>;
    }
    vi.mocked(getServerSession).mockResolvedValue(sessionFor("analyst"));
    renderInRussian(await CabinetLayout({ role: "analyst", locale: "ru", children: <State /> }));

    const [fromMenu] = screen.getAllByRole("button", { name: "Помощник" });
    expect(fromMenu).toBeTruthy();
    if (fromMenu) {
      fireEvent.click(fromMenu);
    }

    await waitFor(() => {
      expect(screen.getByText("открыт")).toBeTruthy();
    });
  });

  it("keeps the prototype notice in the cabinet footer", async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor("admin"));
    renderInRussian(
      await CabinetLayout({ role: "admin", locale: "ru", children: <p>Содержимое</p> }),
    );

    expect(screen.getByRole("contentinfo").textContent).toContain(
      "Прототип, не официальный сервис фонда.",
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

  it("counts the urgent tasks of the analyst", async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor("analyst"));
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } },
    });
    client.setQueryData(["applications", "list", "tasks"], { items: [], total: 5, urgent: 3 });

    renderInRussian(
      await CabinetLayout({ role: "analyst", locale: "ru", children: <p>Содержимое</p> }),
      client,
    );

    const link = screen.getByRole("link", { name: /Мои задачи.*Срочных: 3/ });
    expect(link.getAttribute("href")).toBe("/ru/analyst/tasks");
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
