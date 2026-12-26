import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminMailPage } from "./admin-mail-page";

const fetchMock = vi.fn<typeof fetch>();
const urls: string[] = [];

beforeEach(() => {
  urls.length = 0;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) => {
    urls.push(input instanceof Request ? input.url : input.toString());
    return Promise.resolve(
      Response.json({
        mode: "off",
        items: [
          {
            id: "m1",
            address: "o***@example.test",
            template: "decision",
            locale: "ru",
            status: "failed",
            attempts: 5,
            created_at: "2026-12-26T10:00:00+00:00",
            sent_at: null,
            error: "TimeoutError",
          },
        ],
        page: 1,
        page_size: 25,
        total: 1,
      }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("AdminMailPage", () => {
  it("says that nothing is sent and filters the log", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <AdminMailPage />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText("o***@example.test")).toBeTruthy();
    expect(screen.getByText("Отправка выключена, письма только записываются.")).toBeTruthy();
    expect(screen.getByText("Попыток: 5. Ошибка: TimeoutError")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Состояние"), { target: { value: "failed" } });
    await waitFor(() => {
      expect(urls.at(-1)).toContain("status=failed");
    });
  });
});
