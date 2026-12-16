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

class SizeObserver {
  observe() {
    return undefined;
  }
  unobserve() {
    return undefined;
  }
  disconnect() {
    return undefined;
  }
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("ResizeObserver", SizeObserver);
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

  it("splits the project cost and recalculates it from the slider", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 14, 10));
    fetchMock.mockResolvedValue(
      Response.json({
        ...conditions,
        parameters: {
          max_fund_share_percent: 49,
          max_investment_term_months: 84,
          min_investment_amount: 200_000,
          max_investment_amount: 20_000_000,
          allowed_financing_types: ["equity"],
          prohibited_activity_codes: ["gambling"],
        },
        conditions: [
          ...conditions.conditions,
          { id: "prohibited", title: "Excluded areas", body: "Gambling and casinos." },
        ],
      }),
    );
    renderBlock();

    expect(await screen.findByText("Equity stake")).toBeTruthy();
    expect(screen.getByText("Loan")).toBeTruthy();
    expect(screen.getByText("up to 7 years")).toBeTruthy();
    expect(screen.getByText("84 mo.")).toBeTruthy();
    expect(screen.getByText("up to 2 months")).toBeTruthy();
    expect(screen.getByText("Submitted today, December 14")).toBeTruthy();
    expect(screen.getByText("Decision by February 14, 2027")).toBeTruthy();
    expect(
      screen.getByText("If the fund enters in 2027, it leaves the company no later than 2034."),
    ).toBeTruthy();
    expect(screen.getByText("Excluded areas")).toBeTruthy();
    expect(screen.getByText("Gambling and casinos")).toBeTruthy();
    expect((await screen.findAllByText("$490,000")).length).toBeGreaterThan(0);

    const slider = screen.getByRole("slider", { name: "Your project cost" });
    expect(slider.getAttribute("aria-valuemin")).toBe("450000");
    expect(screen.getByText("The fund invests from $200K to $20M in one project")).toBeTruthy();
    fireEvent.keyDown(slider, { key: "ArrowRight" });

    expect(await screen.findByText("$1,050,000")).toBeTruthy();
    expect((await screen.findAllByText("$514,500")).length).toBeGreaterThan(0);

    fireEvent.pointerOver(screen.getByText("Your company"));
    expect(await screen.findByText("your company invests")).toBeTruthy();
    vi.useRealTimers();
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
