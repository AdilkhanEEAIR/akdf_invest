import { describe, expect, it } from "vitest";
import type { Application } from "@/entities/application";
import type { DocumentItem } from "@/entities/document";
import { requiredDocuments, unfinishedSteps } from "./readiness";

const application: Application = {
  id: "a1",
  number: null,
  status: "draft",
  current_step: "review",
  version: 7,
  organization_id: "o1",
  title: "Малая ГЭС",
  sector_id: "s-energy",
  project_region_id: "r-naryn",
  description: "Станция на горной реке. ".repeat(10),
  goals: "Дать области собственную электроэнергию и новые рабочие места.",
  new_jobs_count: 25,
  planned_start_date: "2027-06-01",
  implementation_months: 30,
  prohibited_flags: {
    defense_dual_use: false,
    gambling: false,
    forced_or_child_labor: false,
    political_parties: false,
  },
  financing_type: "equity",
  total_project_cost: 2_000_000,
  requested_amount: 800_000,
  own_contribution: 1_200_000,
  other_financing: 0,
  investment_term_months: 60,
  current_annual_revenue: 0,
  projected_annual_revenue: 500_000,
  projected_annual_net_profit: 120_000,
  payback_months: 72,
  exit_strategy: "strategic_sale",
  exit_strategy_note: null,
  submitted_at: null,
  decision_due_at: null,
  withdrawal_reason: null,
  created_at: "2026-12-12T10:00:00Z",
  updated_at: "2026-12-12T10:00:00Z",
};

function item(code: string, requiredFor: "submission" | "committee", files: number): DocumentItem {
  return {
    id: code,
    requirement: {
      code,
      group_code: "legal",
      name: code,
      hint: null,
      required_for: requiredFor,
      extensions: ["pdf"],
      kind: "charter",
    },
    status: "requested",
    note: null,
    reviewed_at: null,
    versions: Array.from({ length: files }, (_, index) => ({
      id: `${code}-${String(index)}`,
      application_id: "a1",
      kind: "charter" as const,
      original_filename: "file.pdf",
      mime_type: "application/pdf",
      size_bytes: 10,
      text_status: "extracted" as const,
      text_error: null,
      page_count: 1,
      created_at: "2026-12-12T10:00:00Z",
      version_no: index + 1,
    })),
  };
}

describe("unfinishedSteps", () => {
  it("finds nothing in a complete application", () => {
    expect(unfinishedSteps(application, "2026-12-24")).toEqual([]);
  });

  it("names the steps that still have empty or wrong fields", () => {
    const draft = { ...application, description: "Коротко", payback_months: null };

    expect(unfinishedSteps(draft, "2026-12-24")).toEqual(["project", "finance"]);
  });

  it("sends back to the project when the start date has passed", () => {
    expect(unfinishedSteps(application, "2027-07-01")).toEqual(["project"]);
  });
});

describe("requiredDocuments", () => {
  it("counts only the files needed to submit", () => {
    const { required, missing } = requiredDocuments([
      item("plan", "submission", 1),
      item("model", "submission", 0),
      item("charter", "committee", 0),
    ]);

    expect(required.map((entry) => entry.id)).toEqual(["plan", "model"]);
    expect(missing.map((entry) => entry.id)).toEqual(["model"]);
  });
});
