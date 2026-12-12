import { describe, expect, it } from "vitest";
import type { Application } from "@/entities/application";
import { createFinanceSchema, financeAutosaveChanges, type FinanceValues } from "./finance-schema";
import { createProjectSchema, projectAutosaveChanges, type ProjectValues } from "./project-schema";

const application: Application = {
  id: "a1",
  number: null,
  status: "draft",
  current_step: "project",
  version: 2,
  organization_id: "o1",
  title: "Старое название",
  sector_id: "s1",
  project_region_id: null,
  description: null,
  goals: null,
  new_jobs_count: 10,
  planned_start_date: null,
  implementation_months: null,
  prohibited_flags: null,
  financing_type: "equity",
  total_project_cost: 1_000_000,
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

const projectSchema = createProjectSchema((key) => key, "2026-12-12");
const financeSchema = createFinanceSchema((key) => key);

function project(values: Partial<ProjectValues>): ProjectValues {
  return {
    title: "Старое название",
    sector_id: "s1",
    project_region_id: "",
    description: "",
    goals: "",
    new_jobs_count: 10,
    planned_start_date: "",
    implementation_months: Number.NaN,
    prohibited: {
      defense_dual_use: "no",
      gambling: "no",
      forced_or_child_labor: "no",
      political_parties: "no",
    },
    ...values,
  };
}

describe("autosave changes", () => {
  it("sends only what changed and can be saved", () => {
    const changes = projectAutosaveChanges(
      project({ title: "Цех", description: "Начало описания", new_jobs_count: -1 }),
      application,
      projectSchema,
    );

    expect(changes).toEqual({
      title: "Цех",
      description: "Начало описания",
      prohibited_flags: {
        defense_dual_use: false,
        gambling: false,
        forced_or_child_labor: false,
        political_parties: false,
      },
    });
  });

  it("clears an emptied field and waits for every answer", () => {
    const changes = projectAutosaveChanges(
      project({
        sector_id: "",
        new_jobs_count: Number.NaN,
        prohibited: {
          defense_dual_use: "no",
          gambling: "no",
          forced_or_child_labor: "no",
          political_parties: "",
        } as unknown as ProjectValues["prohibited"],
      }),
      application,
      projectSchema,
    );

    expect(changes).toEqual({ sector_id: null, new_jobs_count: null });
  });

  it("never clears the other sources and saves a typed amount", () => {
    const values = {
      financing_type: "equity",
      total_project_cost: 1_000_000,
      requested_amount: 450_000,
      own_contribution: Number.NaN,
      other_financing: Number.NaN,
      investment_term_months: Number.NaN,
      current_annual_revenue: Number.NaN,
      projected_annual_revenue: Number.NaN,
      projected_annual_net_profit: Number.NaN,
      payback_months: Number.NaN,
      exit_strategy: "",
      exit_strategy_note: "",
    } as unknown as FinanceValues;

    expect(financeAutosaveChanges(values, application, financeSchema)).toEqual({
      requested_amount: 450_000,
    });
  });
});
