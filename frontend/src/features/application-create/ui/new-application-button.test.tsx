import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NewApplicationButton } from "./new-application-button";

const push = vi.fn();
const fetchMock = vi.fn<typeof fetch>();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/applicant",
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  push.mockReset();
  vi.unstubAllGlobals();
});

function renderButton() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <NewApplicationButton />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("NewApplicationButton", () => {
  it("creates a draft and opens the wizard", async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        {
          id: "a9",
          number: null,
          status: "draft",
          current_step: "company",
          version: 1,
          organization_id: "o1",
          title: null,
          sector_id: null,
          project_region_id: null,
          description: null,
          goals: null,
          new_jobs_count: null,
          planned_start_date: null,
          implementation_months: null,
          prohibited_flags: null,
          financing_type: null,
          total_project_cost: null,
          requested_amount: null,
          own_contribution: null,
          other_financing: 0,
          investment_term_months: null,
          current_annual_revenue: null,
          projected_annual_revenue: null,
          projected_annual_net_profit: null,
          payback_months: null,
          exit_strategy: null,
          exit_strategy_note: null,
          submitted_at: null,
          decision_due_at: null,
          withdrawal_reason: null,
          created_at: "2026-12-12T10:00:00Z",
          updated_at: "2026-12-12T10:00:00Z",
        },
        { status: 201 },
      ),
    );
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: "Новая заявка" }));

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/ru/applicant/applications/a9/edit");
    });
  });

  it("shows why a draft could not be created", async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { error: { code: "auth.forbidden", message: "forbidden", details: [] } },
        { status: 403 },
      ),
    );
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: "Новая заявка" }));

    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });
});
