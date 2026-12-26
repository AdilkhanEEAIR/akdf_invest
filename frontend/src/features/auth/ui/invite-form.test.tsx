import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InviteForm } from "./invite-form";

const push = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
const sent: unknown[] = [];
let known = true;

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/invite",
  useSearchParams: () => new URLSearchParams("token=abc"),
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

beforeEach(() => {
  known = true;
  sent.length = 0;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    if (typeof init?.body === "string") {
      sent.push(JSON.parse(init.body));
    }
    if (urlOf(input).endsWith("/check")) {
      return Promise.resolve(
        known
          ? Response.json({
              organization_name: "ОсОО «Сон-Куль»",
              expires_at: "2027-01-02T00:00:00+00:00",
            })
          : Response.json(
              { error: { code: "auth.token_invalid", message: "Нет", details: [] } },
              { status: 400 },
            ),
      );
    }
    return Promise.resolve(
      Response.json({
        user: {
          id: "u1",
          email: "new@example.test",
          full_name: "Асанов Эмиль",
          role: "applicant",
          organization_id: "o1",
          locale: "ru",
          is_active: true,
        },
      }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  push.mockReset();
  vi.unstubAllGlobals();
});

function open() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <InviteForm />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("InviteForm", () => {
  it("names the company and opens its cabinet", async () => {
    open();

    expect(await screen.findByText("ОсОО «Сон-Куль»")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Ваше имя"), { target: { value: "Асанов Эмиль" } });
    fireEvent.change(screen.getByLabelText("Почта для входа"), {
      target: { value: "new@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Пароль"), { target: { value: "long-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Открыть кабинет" }));

    await waitFor(() => {
      expect(push).toHaveBeenCalled();
    });
    expect(sent.at(-1)).toEqual({
      token: "abc",
      full_name: "Асанов Эмиль",
      email: "new@example.test",
      password: "long-password",
      locale: "ru",
    });
  });

  it("explains a link that no longer works", async () => {
    known = false;
    open();

    expect(await screen.findByText("Ссылка не подходит")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Открыть кабинет" })).toBeNull();
  });
});
