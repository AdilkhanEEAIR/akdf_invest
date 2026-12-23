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

    const row = (await screen.findByLabelText("Название energy на русском")).closest("tr");
    const energy = within(row ?? document.body);
    const toggle = energy.getByRole("switch", { name: "Действует: energy" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Отключить" }),
    );

    await waitFor(() => {
      expect(
        screen.getByRole("switch", { name: "Действует: energy" }).getAttribute("aria-checked"),
      ).toBe("false");
    });
    expect(patches).toEqual([{ is_active: false }]);
    expect(screen.getByLabelText("Широта")).toBeTruthy();
    expect(screen.getByText("Новая отрасль")).toBeTruthy();
  });
});
