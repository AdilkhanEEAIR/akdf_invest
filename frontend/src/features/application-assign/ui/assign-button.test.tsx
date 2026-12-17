import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Application } from "@/entities/application";
import { AssignButton } from "./assign-button";

const fetchMock = vi.fn<typeof fetch>();

const application: Application = {
  id: "a1",
  number: "APP-000001",
  status: "in_review",
  current_step: "review",
  version: 4,
  organization_id: "o1",
  assigned_analyst_id: "u-other",
  title: "Переработка плодов",
  sector_id: "s1",
  project_region_id: "r1",
  description: null,
  goals: null,
  new_jobs_count: 40,
  planned_start_date: "2027-03-01",
  implementation_months: 24,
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
};

function renderButton(assigned: string | null) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <AssignButton
          application={{ ...application, assigned_analyst_id: assigned }}
          currentUserId="u-me"
        />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValue(Response.json({ ...application, assigned_analyst_id: "u-me" }));
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("AssignButton", () => {
  it("takes a free application at once", async () => {
    renderButton(null);

    fireEvent.click(screen.getByRole("button", { name: "Взять в работу" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledOnce();
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks before taking another analyst's application", async () => {
    renderButton("u-other");

    fireEvent.click(screen.getByRole("button", { name: "Взять в работу" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Взять в работу чужую заявку?" });
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Взять себе" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledOnce();
    });
  });
});
