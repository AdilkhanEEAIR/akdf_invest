import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { AdminPartnersPage } from "./admin-partners-page";

const fetchMock = vi.fn<typeof fetch>();
const partner = {
  id: "p1",
  name: "Бюро оценки",
  kind: "appraiser",
  region_id: "r1",
  languages: ["ru"],
  about: "Оцениваем имущество.",
  contact: "buro@example.test",
  accredited_until: null as string | null,
  status: "applied",
  expired: false,
  reason: null as string | null,
  decided_by: null as string | null,
  decided_at: null,
  created_at: "2026-12-20T09:00:00Z",
};

function sent(): unknown[] {
  return fetchMock.mock.calls.flatMap(([, init]) =>
    init?.method === "POST" ? [JSON.parse(init.body as string) as unknown] : [],
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (init?.method === "POST") {
      return Promise.resolve(Response.json({ ...partner, status: "rejected" }));
    }
    if (url.includes("/references/regions")) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    const items = url.includes("group=hidden")
      ? [{ ...partner, status: "rejected", reason: "Нет опыта", decided_by: "Асель" }]
      : [partner];
    return Promise.resolve(
      Response.json({ items, page: 1, page_size: 20, total: 1, applied_total: 1 }),
    );
  });
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <AdminPartnersPage />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("AdminPartnersPage", () => {
  it("accredits a partner only with a reason", async () => {
    fireEvent.click(await screen.findByRole("button", { name: "Бюро оценки" }));
    const accept = await screen.findByRole("button", { name: "Принять" });

    fireEvent.click(accept);
    expect(screen.getByText("Напишите основание")).toBeTruthy();
    expect(sent()).toEqual([]);

    fireEvent.change(screen.getByLabelText("Основание"), { target: { value: "Проверили опыт" } });
    fireEvent.click(accept);

    await waitFor(() => {
      expect(sent()).toHaveLength(1);
    });
    expect(sent()[0]).toMatchObject({ action: "accredit", reason: "Проверили опыт" });
  });

  it("asks before rejecting", async () => {
    fireEvent.click(await screen.findByRole("button", { name: "Бюро оценки" }));
    fireEvent.change(await screen.findByLabelText("Основание"), { target: { value: "Нет опыта" } });
    fireEvent.click(screen.getByRole("button", { name: "Отклонить" }));

    const dialog = await screen.findByRole("alertdialog");
    expect(sent()).toEqual([]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Отклонить" }));

    await waitFor(() => {
      expect(sent()).toEqual([{ action: "reject", until: null, reason: "Нет опыта" }]);
    });
  });

  it("offers no decision on a rejected request", async () => {
    fireEvent.click(await screen.findByRole("tab", { name: "Не опубликованы" }));
    await screen.findByText("Отклонён");
    fireEvent.click(screen.getByRole("button", { name: "Бюро оценки" }));

    expect(await screen.findByText(/Отклонённая заявка хранится 90 дней/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Принять" })).toBeNull();
  });
});
