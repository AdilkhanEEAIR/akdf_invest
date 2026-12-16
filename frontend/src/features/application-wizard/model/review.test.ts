import { describe, expect, it } from "vitest";
import type { Application } from "@/entities/application";
import { precheckPayload, stepsWithProblems } from "./review";

const base: Application = {
  id: "a1",
  number: null,
  status: "draft",
  current_step: "review",
  version: 7,
  organization_id: "o1",
  title: "Проект",
  sector_id: "s1",
  project_region_id: "r1",
  description: null,
  goals: null,
  new_jobs_count: 10,
  planned_start_date: null,
  implementation_months: null,
  prohibited_flags: { defense_dual_use: false, gambling: true },
  financing_type: "equity",
  total_project_cost: 1_000_000,
  requested_amount: 400_000,
  own_contribution: 600_000,
  other_financing: 0,
  investment_term_months: 60,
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

describe("review helpers", () => {
  it("builds the precheck request from the draft and the company country", () => {
    expect(precheckPayload(base, "KG")).toEqual({
      country_code: "KG",
      sector_id: "s1",
      financing_type: "equity",
      total_project_cost: 1_000_000,
      own_contribution: 600_000,
      requested_amount: 400_000,
      investment_term_months: 60,
      has_prohibited_activity: true,
    });
    expect(precheckPayload({ ...base, investment_term_months: null }, "KG")).toBeNull();
    expect(precheckPayload({ ...base, own_contribution: null }, "KG")).toBeNull();
  });

  it("names the steps that still have problems", () => {
    expect(
      stepsWithProblems(["requested_amount", "consent_accepted", "title", "documents.charter"]),
    ).toEqual(["project", "finance", "documents"]);
    expect(stepsWithProblems(["consent_accepted"])).toEqual([]);
  });
});
