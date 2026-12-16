import { describe, expect, it } from "vitest";
import { createPrecheckSchema } from "./precheck-schema";

const schema = createPrecheckSchema((key) => key);

const valid = {
  country_code: "KG",
  sector_id: "sector-1",
  financing_type: "equity",
  total_project_cost: 1_000_000,
  own_contribution: 600_000,
  requested_amount: 400_000,
  investment_term_months: 60,
  has_prohibited_activity: false,
};

function errorsOf(values: object): Record<string, string> {
  const errors: Record<string, string> = {};
  const result = schema.safeParse(values);
  for (const issue of result.success ? [] : result.error.issues) {
    errors[String(issue.path[0])] = issue.message;
  }
  return errors;
}

describe("createPrecheckSchema", () => {
  it("accepts a complete answer", () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it("requires a sector and whole numbers", () => {
    expect(errorsOf({ ...valid, sector_id: "", investment_term_months: Number.NaN })).toEqual({
      sector_id: "required",
      investment_term_months: "number",
    });
  });

  it("checks the ranges", () => {
    expect(
      errorsOf({
        ...valid,
        total_project_cost: 500,
        own_contribution: 0,
        requested_amount: 100,
        investment_term_months: 241,
      }),
    ).toEqual({
      total_project_cost: "minCost",
      investment_term_months: "range",
    });
  });

  it("does not let the requested amount exceed the total cost", () => {
    expect(errorsOf({ ...valid, requested_amount: 1_000_001 })).toEqual({
      requested_amount: "greaterThanTotal",
    });
  });

  it("does not let the sources exceed the total cost", () => {
    expect(errorsOf({ ...valid, own_contribution: 600_001 })).toEqual({
      own_contribution: "sourcesOverTotal",
    });
    expect(errorsOf({ ...valid, own_contribution: 500_000 })).toEqual({});
  });
});
