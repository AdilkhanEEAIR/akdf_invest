import { describe, expect, it } from "vitest";
import { createProjectSchema, toProjectChanges, toProjectDefaults } from "./project-schema";

const schema = createProjectSchema((key) => key, "2026-12-12");

const valid = {
  title: "Переработка плодов",
  sector_id: "s1",
  project_region_id: "r1",
  description: "Строительство цеха по переработке плодов и ягод. ".repeat(6),
  goals: "Создать рабочие места и увеличить экспорт продукции региона.",
  new_jobs_count: 40,
  planned_start_date: "2027-03-01",
  implementation_months: 24,
  prohibited: {
    defense_dual_use: "no",
    gambling: "no",
    forced_or_child_labor: "no",
    political_parties: "yes",
  },
};

function messages(values: object): Record<string, string> {
  const errors: Record<string, string> = {};
  const result = schema.safeParse(values);
  for (const issue of result.success ? [] : result.error.issues) {
    errors[issue.path.join(".")] = issue.message;
  }
  return errors;
}

describe("project step schema", () => {
  it("accepts a complete project", () => {
    expect(messages(valid)).toEqual({});
  });

  it("rejects a short description, a past date and a missing answer", () => {
    expect(
      messages({
        ...valid,
        description: "Коротко",
        planned_start_date: "2026-12-11",
        prohibited: { ...valid.prohibited, gambling: undefined },
      }),
    ).toEqual({
      description: "descriptionLength",
      planned_start_date: "pastDate",
      "prohibited.gambling": "choose",
    });
  });

  it("turns answers into flags and flags back into answers", () => {
    const parsed = schema.parse(valid);
    const changes = toProjectChanges(parsed);

    expect(changes.prohibited_flags).toEqual({
      defense_dual_use: false,
      gambling: false,
      forced_or_child_labor: false,
      political_parties: true,
    });
    expect("prohibited" in changes).toBe(false);
  });

  it("leaves empty numbers out of the defaults", () => {
    const defaults = toProjectDefaults({
      id: "a1",
      number: null,
      status: "draft",
      current_step: "project",
      version: 1,
      organization_id: "o1",
      title: null,
      sector_id: null,
      project_region_id: null,
      description: null,
      goals: null,
      new_jobs_count: null,
      planned_start_date: null,
      implementation_months: 12,
      prohibited_flags: { gambling: true },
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
    });

    expect("new_jobs_count" in defaults).toBe(false);
    expect(defaults.implementation_months).toBe(12);
    expect(defaults.prohibited).toEqual({ gambling: "yes" });
  });
});
