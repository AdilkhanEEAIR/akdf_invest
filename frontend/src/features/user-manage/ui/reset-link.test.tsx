import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ResetLinkDialog } from "./reset-link";

const fetchMock = vi.fn<typeof fetch>();
const urls: string[] = [];
const link = "http://localhost:3000/ru/password/reset?token=abc";
const expiresAt = "2026-12-15T12:30:00+00:00";

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) => {
    urls.push(urlOf(input));
    return Promise.resolve(Response.json({ reset_url: link, expires_at: expiresAt }));
  });
});

afterEach(() => {
  fetchMock.mockReset();
  urls.length = 0;
  vi.unstubAllGlobals();
});

describe("ResetLinkDialog", () => {
  it("shows the issued link with its expiry", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
        <QueryClientProvider client={new QueryClient()}>
          <ResetLinkDialog userId="u2" name="Бакыт" open onOpenChange={vi.fn()} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    fireEvent.click(
      within(
        await screen.findByRole("alertdialog", { name: "Выдать ссылку восстановления для Бакыт?" }),
      ).getByRole("button", { name: "Выдать ссылку" }),
    );

    const field = await screen.findByRole<HTMLInputElement>("textbox", {
      name: "Ссылка восстановления для Бакыт",
    });
    expect(field.value).toBe(link);
    const time = new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit" }).format(
      new Date(expiresAt),
    );
    const issued = within(
      screen.getByRole("alertdialog", { name: "Ссылка восстановления для Бакыт" }),
    );
    expect(issued.getByText(`Действует до ${time}. Передайте её пользователю.`)).toBeTruthy();
    expect(issued.getByRole("button", { name: "Скопировать" })).toBeTruthy();
    expect(urls).toEqual(["/api/v1/admin/users/u2/reset-link"]);
  });
});
