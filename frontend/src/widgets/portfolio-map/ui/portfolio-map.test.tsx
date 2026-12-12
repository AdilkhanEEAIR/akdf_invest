import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortfolioMap } from "./portfolio-map";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValue(
    Response.json({
      items: [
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
      ],
    }),
  );
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderMap(mode: "map" | "table" = "map") {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <PortfolioMap regions={[{ id: "r1", projects: 2, invested_amount: 800000 }]} mode={mode} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("PortfolioMap", () => {
  it("falls back to a table by region when the browser is offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    renderMap();

    expect(screen.getByText("Карта не загрузилась, показана таблица по регионам.")).toBeTruthy();
    const row = (await screen.findByText("Чуйская область")).closest("tr");
    expect(within(row ?? document.body).getByText("800 000 USD")).toBeTruthy();
  });

  it("can show only the table", async () => {
    renderMap("table");

    expect(await screen.findByRole("table", { name: "Проекты по регионам" })).toBeTruthy();
    expect(screen.queryByText(/Карта не загрузилась/)).toBeNull();
  });
});
