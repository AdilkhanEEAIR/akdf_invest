import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "./login-form";

const push = vi.fn();
const replace = vi.fn();
let searchString = "";
const fetchMock = vi.fn<typeof fetch>();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/login",
  useSearchParams: () => new URLSearchParams(searchString),
  useRouter: () => ({
    push,
    replace,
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

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const signedInUser = {
  id: "u1",
  email: "owner@example.test",
  full_name: "Асель",
  role: "applicant",
  organization_id: "o1",
  locale: "ru",
  is_active: true,
};

function urlOf(input: RequestInfo | URL | undefined): string {
  if (input === undefined) {
    return "";
  }
  if (typeof input === "string") {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

function answerLogin(response: () => Response) {
  fetchMock.mockImplementation((input) =>
    Promise.resolve(
      urlOf(input).endsWith("/auth/login")
        ? response()
        : jsonResponse({ error: { code: "auth.unauthenticated", message: "x" } }, 401),
    ),
  );
}

function loginCalls() {
  return fetchMock.mock.calls.filter(([url]) => urlOf(url).endsWith("/auth/login"));
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  answerLogin(() => jsonResponse({ user: signedInUser }, 200));
  searchString = "";
});

afterEach(() => {
  fetchMock.mockReset();
  push.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
});

describe("LoginForm", () => {
  it("shows field errors without calling the server", async () => {
    renderForm();

    fill("not-an-email", "");

    expect(await screen.findByText("Введите email в формате name@example.com")).toBeTruthy();
    expect(screen.getByText("Заполните поле")).toBeTruthy();
    expect(loginCalls()).toHaveLength(0);
  });

  it("shows one general message for wrong credentials", async () => {
    answerLogin(() =>
      jsonResponse({ error: { code: "auth.invalid_credentials", message: "Invalid" } }, 401),
    );
    renderForm();

    fill("owner@example.test", "wrong-password");

    expect((await screen.findByRole("alert")).textContent).toBe("Неверный email или пароль");
    expect(push).not.toHaveBeenCalled();
  });

  it("signs in and goes back to the requested page", async () => {
    searchString = "next=%2Fapplicant";
    renderForm();

    fill("owner@example.test", "correct-horse-battery");

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/ru/applicant");
    });
  });

  it("explains why an idle session ended", () => {
    searchString = "next=%2Fapplicant&reason=idle";
    renderForm();

    expect(screen.getByRole("status").textContent).toContain("час ничего не делали");
  });

  it("ignores an external return address", async () => {
    searchString = "next=https%3A%2F%2Fevil.example";
    renderForm();

    fill("owner@example.test", "correct-horse-battery");

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/ru/applicant");
    });
  });

  it("asks for a code when the account has a second step", async () => {
    fetchMock.mockImplementation((input) => {
      const url = urlOf(input);
      if (url.endsWith("/auth/login")) {
        return Promise.resolve(
          jsonResponse(
            { user: null, second_step: { token: "t1", expires_at: "2026-12-26T10:05:00Z" } },
            200,
          ),
        );
      }
      return Promise.resolve(
        url.endsWith("/auth/login/code")
          ? jsonResponse({ user: signedInUser }, 200)
          : jsonResponse({ error: { code: "auth.unauthenticated", message: "x" } }, 401),
      );
    });
    renderForm();

    fill("owner@example.test", "correct-horse-battery");
    fireEvent.change(await screen.findByLabelText("Код из приложения"), {
      target: { value: "123456" },
    });
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Войти" }));

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/ru/applicant");
    });
    const sent = fetchMock.mock.calls.find(([url]) => urlOf(url).endsWith("/auth/login/code"));
    expect(sent?.[1]?.body).toBe(JSON.stringify({ token: "t1", code: "123456" }));
  });

  it("sends a person without the required step to connect it", async () => {
    answerLogin(() => jsonResponse({ user: signedInUser, second_step_required: true }, 200));
    renderForm();

    fill("owner@example.test", "correct-horse-battery");

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/ru/second-step");
    });
  });

  it("leaves the page right away when the session is still alive", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse({ user: signedInUser }, 200)));
    renderForm();

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/ru/applicant");
    });
  });
});
