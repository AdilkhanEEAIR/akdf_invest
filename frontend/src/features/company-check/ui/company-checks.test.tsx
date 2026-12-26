import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CompanyChecks } from "./company-checks";

const registry = {
  system: "company_registry",
  is_enabled: true,
  can_request: true,
  needs_consent: false,
  last: null,
};
const bureau = { ...registry, system: "credit_bureau", can_request: false, needs_consent: true };
const answered = {
  ...registry,
  last: {
    answer: { status: "liquidation" },
    simulated: true,
    created_at: "2026-12-27T05:00:00Z",
    requested_by: "Айбек Аналитиков",
  },
};
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function show(canAsk: boolean, before: unknown[], after: unknown[] = before) {
  fetchMock.mockImplementation((_, init) =>
    Promise.resolve(Response.json({ items: init?.method === "POST" ? after : before })),
  );
  return render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <CompanyChecks applicationId="a1" canAsk={canAsk} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("CompanyChecks", () => {
  it("marks the answer as simulated and explains a missing consent", async () => {
    show(true, [registry, bureau], [answered, bureau]);

    fireEvent.click(
      await screen.findByRole("button", { name: "Запросить: Реестр юридических лиц" }),
    );

    expect(await screen.findByText("Компания в процессе ликвидации.")).toBeTruthy();
    expect(screen.getByText("Имитация")).toBeTruthy();
    expect(screen.getByText(/это не сведения о настоящей компании/)).toBeTruthy();
    expect(screen.getByText(/Сначала примите в документах/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Кредитное бюро/ })).toBeNull();
  });

  it("shows the board only received answers and nothing when there are none", async () => {
    show(false, [answered, bureau]);
    expect(await screen.findByText("Компания в процессе ликвидации.")).toBeTruthy();
    expect(screen.queryByText("Кредитное бюро")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("stays hidden from the board without answers", async () => {
    const { container } = show(false, [registry, bureau]);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    expect(container.textContent).toBe("");
  });
});
