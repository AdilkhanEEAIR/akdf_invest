import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminReferencesView } from "./admin-references-view";

const fetchMock = vi.fn<typeof fetch>();
const patches: unknown[] = [];

let sectors = [
  {
    id: "s1",
    code: "energy",
    name_ru: "Энергетика",
    name_ky: "Энергетика",
    name_en: "Energy",
    is_active: true,
    is_priority: true,
  },
];
const regions = [
  {
    id: "r1",
    code: "chui",
    name_ru: "Чуйская область",
    name_ky: "Чүй облусу",
    name_en: "Chui Region",
    latitude: 42.8,
    longitude: 74.6,
    is_active: true,
  },
];

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (init?.method === "PATCH") {
      patches.push(typeof init.body === "string" ? JSON.parse(init.body) : null);
      sectors = sectors.map((item) => ({ ...item, is_active: false }));
      return Promise.resolve(Response.json(sectors[0]));
    }
    if (url.endsWith("/document-requirements")) {
      return Promise.resolve(Response.json({ items: [] }));
    }
    return Promise.resolve(
      Response.json({ items: url.includes("/references/sectors") ? sectors : regions }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  patches.length = 0;
  vi.unstubAllGlobals();
});

describe("AdminReferencesView", () => {
  it("disables a sector and shows the region coordinates form", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <AdminReferencesView />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByRole("tab", { name: "Отрасли 1" })).toBeTruthy();
    const row = (await screen.findByText("Энергетика")).closest("li");
    const energy = within(row ?? document.body);
    expect(energy.getByText("energy")).toBeTruthy();
    const toggle = energy.getByRole("switch", { name: "Действует: Энергетика" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Отключить" }),
    );

    await waitFor(() => {
      expect(
        screen.getByRole("switch", { name: "Действует: Энергетика" }).getAttribute("aria-checked"),
      ).toBe("false");
    });
    expect(patches).toEqual([{ is_active: false }]);
    fireEvent.click(energy.getByRole("button", { name: "Изменить: Энергетика" }));
    const panel = within(await screen.findByRole("dialog", { name: "Отрасль" }));
    expect(panel.getByLabelText<HTMLInputElement>("Название на английском").value).toBe("Energy");
    expect(panel.queryByLabelText("Код (латиница)")).toBeNull();
    fireEvent.click(panel.getByRole("button", { name: "Закрыть панель" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    fireEvent.click(screen.getByRole("tab", { name: /^Регионы/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Новый регион" }));
    const adding = within(await screen.findByRole("dialog", { name: "Новый регион" }));
    expect(adding.getByLabelText("Широта")).toBeTruthy();
    expect(adding.getByLabelText("Код (латиница)")).toBeTruthy();
  });
});
