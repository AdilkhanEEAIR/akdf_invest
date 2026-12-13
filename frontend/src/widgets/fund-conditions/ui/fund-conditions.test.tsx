import messages from "@messages/en.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FundConditionsBlock } from "./fund-conditions";

const fetchMock = vi.fn<typeof fetch>();

const conditions = {
  name: "Default profile",
  currency: "USD",
  decision_deadline_months: 2,
  parameters: { max_fund_share_percent: 49 },
  conditions: [
    { id: "share", title: "Fund share", body: "The fund takes no more than 49%." },
    { id: "term", title: "Term", body: "Investment term up to 10 years." },
  ],
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function renderBlock() {
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <FundConditionsBlock />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("FundConditionsBlock", () => {
  it("shows the conditions in the interface language", async () => {
    fetchMock.mockResolvedValue(Response.json(conditions));
    renderBlock();

    expect(await screen.findByText("The fund takes no more than 49%.")).toBeTruthy();
    expect(screen.getByText("up to 49%")).toBeTruthy();
    expect(screen.getByText("Investment term up to 10 years.")).toBeTruthy();
    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get("Accept-Language")).toBe("en");
  });

  it("offers a retry after an error", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    fetchMock.mockResolvedValueOnce(Response.json(conditions));
    renderBlock();

    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(screen.getByText("The fund takes no more than 49%.")).toBeTruthy();
    });
  });
});
