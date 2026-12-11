import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "./login-form";

const push = vi.fn();
const fetchMock = vi.fn<typeof fetch>();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/login",
  useRouter: () => ({
    push,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
  }),
}));

function renderForm() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <LoginForm />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Пароль"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Войти" }));
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  push.mockReset();
  vi.unstubAllGlobals();
});

describe("LoginForm", () => {
  it("shows field errors without calling the server", async () => {
    renderForm();

    fill("not-an-email", "");

    expect(await screen.findByText("Введите email в формате name@example.com")).toBeTruthy();
    expect(screen.getByText("Заполните поле")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows one general message for wrong credentials", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: "auth.invalid_credentials", message: "Invalid" } }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );
    renderForm();

    fill("owner@example.test", "wrong-password");

    expect((await screen.findByRole("alert")).textContent).toBe("Неверный email или пароль");
    expect(push).not.toHaveBeenCalled();
  });

  it("signs in and leaves the page", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          user: {
            id: "u1",
            email: "owner@example.test",
            full_name: "Асель",
            role: "applicant",
            organization_id: "o1",
            locale: "ru",
            is_active: true,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    renderForm();

    fill("owner@example.test", "correct-horse-battery");

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/ru");
    });
  });
});
