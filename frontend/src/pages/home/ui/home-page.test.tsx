import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomePage } from "./home-page";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function renderHome() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <HomePage />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("HomePage", () => {
  it("shows the project name and the steps", () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined));
    renderHome();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(messages.pages.home.title);
    expect(
      within(screen.getByRole("list", { name: messages.pages.home.figures.label })).getAllByRole(
        "link",
      ),
    ).toHaveLength(4);
    expect(
      screen.getByRole("link", { name: messages.pages.home.checkProject }).getAttribute("href"),
    ).toBe("/ru/precheck");
  });

  it("keeps the page working when the fund conditions fail to load", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    renderHome();

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(messages.pages.home.title);
  });
});
