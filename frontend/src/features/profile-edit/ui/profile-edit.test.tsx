import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmailChoice } from "./email-choice";
import { PasswordChangeForm } from "./password-change-form";
import { ProfileForm } from "./profile-form";

const fetchMock = vi.fn<typeof fetch>();
const calls: { url: string; body: unknown }[] = [];
const replace = vi.fn();

const user = {
  id: "u1",
  email: "owner@example.test",
  full_name: "Асель",
  role: "applicant" as const,
  organization_id: "o1",
  locale: "ru" as const,
  is_active: true,
};

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/profile",
  useRouter: () => ({ push: vi.fn(), replace, prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    calls.push({ url: urlOf(input), body });
    if (urlOf(input).endsWith("/users/me")) {
      return Promise.resolve(Response.json({ ...user, full_name: "Асель Т.", locale: "ky" }));
    }
    return Promise.resolve(new Response(null, { status: 204 }));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  calls.length = 0;
  replace.mockReset();
  vi.unstubAllGlobals();
});

function renderWith(children: ReactNode) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("ProfileForm", () => {
  it("turns one letter off and leaves the others", async () => {
    renderWith(<EmailChoice user={{ ...user, muted_emails: ["decision"] }} />);

    const reminder = screen.getByRole("switch", { name: "Напоминание о сроке" });
    expect(reminder.getAttribute("aria-checked")).toBe("true");
    expect(
      screen.getByRole("switch", { name: "Решение по заявке" }).getAttribute("aria-checked"),
    ).toBe("false");
    fireEvent.click(reminder);

    await waitFor(() => {
      expect(calls.at(-1)?.body).toEqual({ muted_emails: ["decision", "deadline_reminder"] });
    });
  });

  it("saves the name and switches the interface to the new language", async () => {
    renderWith(<ProfileForm user={user} />);

    fireEvent.change(screen.getByLabelText("Имя и фамилия"), { target: { value: "Асель Т." } });
    fireEvent.change(screen.getByLabelText("Язык интерфейса"), { target: { value: "ky" } });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    expect(await screen.findByText("Сохранено")).toBeTruthy();
    expect(calls[0]?.body).toEqual({ full_name: "Асель Т.", locale: "ky" });
    expect(replace).toHaveBeenCalled();
  });
});

describe("PasswordChangeForm", () => {
  it("needs the current password and a matching repeat", async () => {
    renderWith(<PasswordChangeForm />);

    fireEvent.change(screen.getByLabelText("Текущий пароль"), {
      target: { value: "old-password" },
    });
    fireEvent.change(screen.getByLabelText("Новый пароль"), {
      target: { value: "new-password-1" },
    });
    fireEvent.change(screen.getByLabelText("Повторите новый пароль"), {
      target: { value: "new-password-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Сменить пароль" }));

    expect(await screen.findByText("Пароль изменён, другие сессии закрыты")).toBeTruthy();
    expect(calls).toEqual([
      {
        url: "/api/v1/users/me/password",
        body: { current_password: "old-password", new_password: "new-password-1" },
      },
    ]);
  });
});
