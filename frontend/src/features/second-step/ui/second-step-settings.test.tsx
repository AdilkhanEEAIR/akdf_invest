import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SecondStepSettings } from "./second-step-settings";

const fetchMock = vi.fn<typeof fetch>();
const sent: { url: string; body: unknown }[] = [];
const off = { enabled: false, required: false, enabled_at: null, codes_left: 0 };
const on = { enabled: true, required: false, enabled_at: "2026-12-20T08:00:00Z", codes_left: 10 };
let state: typeof off | typeof on = off;

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  state = off;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (init?.method !== "POST") {
      return Promise.resolve(Response.json(state));
    }
    const body: unknown = typeof init.body === "string" ? JSON.parse(init.body) : null;
    sent.push({ url, body });
    if (url.endsWith("/start")) {
      return Promise.resolve(Response.json({ secret: "ABCDEFGH", uri: "otpauth://totp/AKDF" }));
    }
    if (url.endsWith("/disable")) {
      state = off;
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    state = on;
    return Promise.resolve(Response.json({ codes: ["AAAA-BBBB-CCCC-DDDD"] }));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  sent.length = 0;
  vi.unstubAllGlobals();
});

function renderSettings() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <SecondStepSettings />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("SecondStepSettings", () => {
  it("connects the app and shows the backup codes once", async () => {
    renderSettings();

    fireEvent.click(await screen.findByRole("button", { name: "Подключить" }));
    fireEvent.change(screen.getByLabelText("Пароль"), { target: { value: "my-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Дальше" }));
    expect((await screen.findByRole("group", { name: "Ключ для приложения" })).textContent).toBe(
      "ABCD EFGH",
    );
    fireEvent.change(screen.getByLabelText("Код из приложения"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Подключить" }));

    expect(await screen.findByText("AAAA-BBBB-CCCC-DDDD")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Я сохранил коды" }));
    expect(await screen.findByText("осталось 10 резервных кодов")).toBeTruthy();
    expect(screen.queryByText("AAAA-BBBB-CCCC-DDDD")).toBeNull();
    expect(sent.map((call) => call.body)).toEqual([
      { password: "my-password" },
      { code: "123456" },
    ]);
  });

  it("turns the step off with the password and a code", async () => {
    state = { ...on, codes_left: 2 };
    renderSettings();

    expect(await screen.findByText("Резервных кодов мало, получите новые")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Отключить" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Отключить второй шаг?" });
    fireEvent.change(within(dialog).getByLabelText("Пароль"), { target: { value: "p" } });
    fireEvent.change(within(dialog).getByLabelText("Код из приложения или резервный"), {
      target: { value: "123456" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Отключить" }));

    await waitFor(() => {
      expect(sent.at(-1)?.body).toEqual({ password: "p", code: "123456" });
    });
    expect(await screen.findByRole("button", { name: "Подключить" })).toBeTruthy();
  });

  it("does not offer to turn off a required step", async () => {
    state = { ...on, required: true };
    renderSettings();

    expect(await screen.findByText("Для вашей роли второй шаг обязателен.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Отключить" })).toBeNull();
  });
});
