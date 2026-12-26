import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { ApiKeys } from "./api-keys";

const fetchMock = vi.fn<typeof fetch>();
const active = {
  id: "k1",
  name: "Таблица руководителя",
  prefix: "akdf_abcdefg",
  expires_on: "2027-03-01",
  state: "active",
  created_by: "Админ",
  created_at: "2026-12-20T09:00:00Z",
  last_used_at: null,
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.includes("/revoke")) {
      return Promise.resolve(Response.json({ ...active, state: "revoked" }));
    }
    if (init?.method === "POST") {
      return Promise.resolve(Response.json({ ...active, key: "akdf_secret-value" }));
    }
    return Promise.resolve(
      Response.json({ items: [active, { ...active, id: "k2", name: "Старый", state: "expired" }] }),
    );
  });
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <ApiKeys />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("ApiKeys", () => {
  it("shows a new key once and forgets it after closing", async () => {
    fireEvent.click(screen.getByRole("button", { name: "Выпустить ключ" }));
    fireEvent.click(await screen.findByRole("button", { name: "Выпустить" }));
    expect(screen.getByText("Напишите, для чего ключ")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Для чего ключ"), { target: { value: "Отчёт" } });
    fireEvent.click(screen.getByRole("button", { name: "Выпустить" }));
    expect(await screen.findByDisplayValue("akdf_secret-value")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Закрыть" }));
    fireEvent.click(await screen.findByRole("button", { name: "Выпустить ключ" }));
    await waitFor(() => {
      expect(screen.queryByDisplayValue("akdf_secret-value")).toBeNull();
    });
  });

  it("revokes only after a confirmation", async () => {
    fireEvent.click(
      await screen.findByRole("button", { name: "Отозвать ключ «Таблица руководителя»" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);

    fireEvent.click(within(dialog).getByRole("button", { name: "Отозвать" }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(true);
    });
  });
});
