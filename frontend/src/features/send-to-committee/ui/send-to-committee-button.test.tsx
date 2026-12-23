import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Application } from "@/entities/application";
import { SendToCommitteeButton } from "./send-to-committee-button";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

const application = {
  id: "a1",
  number: "APP-000001",
  status: "in_review",
  current_step: "review",
  version: 4,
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
  created_at: "2026-12-01T09:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
} satisfies Application;

const charter = {
  id: "i1",
  requirement: {
    code: "charter",
    group_code: "legal",
    name: "Устав",
    hint: null,
    required_for: "committee",
    extensions: ["pdf"],
    kind: "charter",
  },
  note: null,
  reviewed_at: null,
  versions: [],
};

function respond(status: "accepted" | "received", details: { field: string }[]) {
  fetchMock.mockImplementation((_, init) =>
    Promise.resolve(
      init?.method === "POST"
        ? Response.json(
            {
              error: {
                code: "application.incomplete",
                message: "Заявка не готова",
                details: details.map(({ field }) => ({
                  field,
                  code: "condition_failed",
                  message: field,
                })),
              },
            },
            { status: 422 },
          )
        : Response.json({
            items: [{ ...charter, status }],
            ready: { accepted: status === "accepted" ? 1 : 0, required: 1 },
          }),
    ),
  );
}

function renderButton() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <SendToCommitteeButton application={application} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("SendToCommitteeButton", () => {
  it("explains that the conclusion is missing", async () => {
    respond("accepted", [{ field: "conclusion" }]);
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: "Передать на комитет" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Передать" }),
    );

    expect((await screen.findByRole("alert")).textContent).toBe("Сначала сохраните заключение.");
  });

  it("is locked and names the documents that are not accepted", async () => {
    respond("received", []);
    renderButton();

    expect(
      await screen.findByText("Примите документы на вкладке «Документы»: Устав."),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Передать на комитет" }).hasAttribute("disabled"),
    ).toBe(true);
  });
});
