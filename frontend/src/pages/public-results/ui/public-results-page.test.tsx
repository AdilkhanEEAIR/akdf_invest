import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublicResultsPage } from "./public-results-page";

const fetchMock = vi.fn<typeof fetch>();

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  fetchMock.mockImplementation((input) => {
    const url = urlOf(input);
    if (url.includes("/public/portfolio")) {
      return Promise.resolve(
        Response.json({
          projects_total: 2,
          invested_amount: 800000,
          planned_jobs: 50,
          by_sector: [{ id: "s1", projects: 2 }],
          by_region: [{ id: "r1", projects: 2 }],
        }),
      );
    }
    return Promise.resolve(
      Response.json({
        items: [
          {
            id: url.includes("regions") ? "r1" : "s1",
            code: "x",
            name_ru: url.includes("regions") ? "Чуйская область" : "Садоводство",
            name_ky: "x",
            name_en: "x",
            latitude: 42.8,
            longitude: 74.6,
            is_active: true,
            is_priority: true,
          },
        ],
      }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PublicResultsPage", () => {
  it("shows only aggregated figures", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <PublicResultsPage />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findByText("800 000 USD")).toBeTruthy();
    expect(screen.getByText("50")).toBeTruthy();
    expect(await screen.findByText("Садоводство")).toBeTruthy();
    expect(screen.getAllByText("2 проекта").length).toBeGreaterThan(0);
    expect(await screen.findByText("Чуйская область")).toBeTruthy();
    expect(screen.queryByText(/ОсОО/)).toBeNull();
  });
});
