import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordForgotForm } from "./password-forgot-form";
import { PasswordResetForm } from "./password-reset-form";

const fetchMock = vi.fn<typeof fetch>();
const bodies: unknown[] = [];
let searchString = "";
let reply: () => Response = () => new Response(null, { status: 204 });

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/password/reset",
  useSearchParams: () => new URLSearchParams(searchString),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((_input, init) => {
    if (typeof init?.body === "string") {
      bodies.push(JSON.parse(init.body));
    }
    return Promise.resolve(reply());
  });
});

afterEach(() => {
  fetchMock.mockReset();
  bodies.length = 0;
  searchString = "";
  reply = () => new Response(null, { status: 204 });
  vi.unstubAllGlobals();
});

function renderWith(children: ReactNode) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("PasswordForgotForm", () => {
  it("asks for a link and says the same thing for any email", async () => {
    reply = () => new Response(null, { status: 202 });
    renderWith(<PasswordForgotForm />);

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "owner@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Получить ссылку" }));

    expect(await screen.findByText("Ссылка готова, если такой email есть")).toBeTruthy();
    expect(bodies).toEqual([{ email: "owner@example.test" }]);
  });
});

describe("PasswordResetForm", () => {
  it("checks the repeat and sends the token with the new password", async () => {
    searchString = "token=abc";
    renderWith(<PasswordResetForm />);

    fireEvent.change(screen.getByLabelText("Новый пароль"), {
      target: { value: "new-password-1" },
    });
    fireEvent.change(screen.getByLabelText("Повторите пароль"), {
      target: { value: "new-password-2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить пароль" }));
    expect(await screen.findByText("Пароли не совпадают")).toBeTruthy();
    expect(bodies).toEqual([]);

    fireEvent.change(screen.getByLabelText("Повторите пароль"), {
      target: { value: "new-password-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить пароль" }));

    expect(await screen.findByText("Пароль изменён")).toBeTruthy();
    expect(bodies).toEqual([{ token: "abc", new_password: "new-password-1" }]);
  });

  it("offers a new link when the token is missing", () => {
    renderWith(<PasswordResetForm />);
    expect(screen.getByText("Ссылка не подходит")).toBeTruthy();
  });

  it("offers a new link when the server rejects the token", async () => {
    searchString = "token=old";
    reply = () =>
      Response.json(
        { error: { code: "auth.token_invalid", message: "Ссылка неверна", request_id: "r" } },
        { status: 400 },
      );
    renderWith(<PasswordResetForm />);

    for (const label of ["Новый пароль", "Повторите пароль"]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: "new-password-1" } });
    }
    fireEvent.click(screen.getByRole("button", { name: "Сохранить пароль" }));

    expect(await screen.findByText("Ссылка не подходит")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Запросить новую ссылку" })).toBeTruthy();
  });
});
