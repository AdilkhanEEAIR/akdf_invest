import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminUsersView } from "./admin-users-view";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/admin",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

const fetchMock = vi.fn<typeof fetch>();
const sent: { method: string; url: string; body: unknown }[] = [];

const user = (id: string, name: string, role: string, active = true) => ({
  id,
  email: `${id}@example.test`,
  full_name: name,
  role,
  organization_id: null,
  locale: "ru",
  is_active: active,
});

let users = [user("me", "Админ Демо", "admin"), user("u2", "Аналитик Один", "analyst")];

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    const method = init?.method ?? "GET";
    const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    sent.push({ method, url, body });
    if (url.endsWith("/auth/me")) {
      return Promise.resolve(Response.json({ user: user("me", "Админ Демо", "admin") }));
    }
    if (method === "POST") {
      const created = user("u3", "Новый Член", "board");
      users = [...users, created];
      return Promise.resolve(Response.json(created, { status: 201 }));
    }
    if (method === "PATCH") {
      users = users.map((item) => (item.id === "u2" ? { ...item, is_active: false } : item));
      return Promise.resolve(Response.json(users[1]));
    }
    return Promise.resolve(
      Response.json({ items: users, page: 1, page_size: 20, total: users.length }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  sent.length = 0;
  users = [user("me", "Админ Демо", "admin"), user("u2", "Аналитик Один", "analyst")];
  vi.unstubAllGlobals();
});

function renderView() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <AdminUsersView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("AdminUsersView", () => {
  it("creates a staff member and blocks another one but not the admin", async () => {
    renderView();

    const own = (await screen.findByText("Админ Демо")).closest("tr");
    expect(screen.getByRole("columnheader", { name: "Действия" })).toBeTruthy();
    expect(await within(own ?? document.body).findByText("это вы")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Добавить сотрудника" }));
    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "new@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Имя и фамилия"), { target: { value: "Новый Член" } });
    fireEvent.change(document.getElementById("new-user-role") ?? document.body, {
      target: { value: "board" },
    });
    fireEvent.change(screen.getByLabelText("Временный пароль, не короче 10 символов"), {
      target: { value: "board-password-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Создать" }));

    expect(await screen.findByText("Сотрудник создан")).toBeTruthy();
    expect(await screen.findByText("Новый Член")).toBeTruthy();
    expect(sent.find((item) => item.method === "POST")?.body).toEqual({
      email: "new@example.test",
      expertise: null,
      full_name: "Новый Член",
      role: "board",
      password: "board-password-1",
    });
    fireEvent.click(screen.getByRole("button", { name: "Закрыть панель" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    const analyst = within(screen.getByText("Аналитик Один").closest("tr") ?? document.body);
    expect(analyst.getByText("u2@example.test")).toBeTruthy();
    fireEvent.keyDown(analyst.getByRole("button", { name: "Действия: Аналитик Один" }), {
      key: "Enter",
    });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Заблокировать" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Заблокировать" }),
    );
    await waitFor(() => {
      expect(analyst.getByText("Заблокирован")).toBeTruthy();
    });
    expect(sent.find((item) => item.method === "PATCH")).toEqual({
      method: "PATCH",
      url: "/api/v1/admin/users/u2",
      body: { is_active: false },
    });
  });

  it("changes a role in a dialog", async () => {
    renderView();

    fireEvent.keyDown(await screen.findByRole("button", { name: "Действия: Аналитик Один" }), {
      key: "Enter",
    });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Сменить роль" }));
    const dialog = within(await screen.findByRole("alertdialog", { name: "Роль: Аналитик Один" }));
    const change = dialog.getByRole("button", { name: "Сменить" });
    expect(change.hasAttribute("disabled")).toBe(true);
    fireEvent.change(dialog.getByLabelText("Роль"), { target: { value: "board" } });
    fireEvent.click(change);

    await waitFor(() => {
      expect(sent.find((item) => item.method === "PATCH")?.body).toEqual({ role: "board" });
    });
  });

  it("offers to clear the filters when no one is found", async () => {
    users = [];
    renderView();

    expect(await screen.findByText("Никого не нашли")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Сбросить фильтры" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Роль"), { target: { value: "board" } });
    fireEvent.click(await screen.findByRole("button", { name: "Сбросить фильтры" }));
    expect(screen.getByLabelText<HTMLSelectElement>("Роль").value).toBe("");
  });

  it("filters by text", async () => {
    renderView();
    await screen.findByText("Аналитик Один");

    fireEvent.change(screen.getByLabelText("Поиск по имени или email"), {
      target: { value: "один" },
    });

    await waitFor(() => {
      expect(sent.some((item) => item.url.includes("q=%D0%BE%D0%B4%D0%B8%D0%BD"))).toBe(true);
    });
  });
});
