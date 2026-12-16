import { describe, expect, it } from "vitest";
import { createFinanceSchema, sharePercent, toFinanceChanges } from "./finance-schema";
import { ruleHints } from "./rule-hints";

const schema = createFinanceSchema((key) => key);

const valid = {
  financing_type: "equity",
  total_project_cost: 1_000_000,
  requested_amount: 400_000,
  own_contribution: 500_000,
  other_financing: 100_000,
  investment_term_months: 60,
  current_annual_revenue: 300_000,
  projected_annual_revenue: 900_000,
  projected_annual_net_profit: 150_000,
  payback_months: 48,
  exit_strategy: "founders_buyback",
  exit_strategy_note: "",
};

function messages(values: object): Record<string, string> {
  const errors: Record<string, string> = {};
  const result = schema.safeParse(values);
  for (const issue of result.success ? [] : result.error.issues) {
    errors[issue.path.join(".")] = issue.message;
  }
  return errors;
}

const parameters = {
  allowed_financing_types: ["equity"],
  max_fund_share_percent: 49,
  max_investment_term_months: 84,
};

describe("finance step schema", () => {
  it("accepts sources that add up to the cost", () => {
    expect(messages(valid)).toEqual({});
  });

  it("reports sources that do not add up and a profit above revenue", () => {
    expect(
      messages({ ...valid, own_contribution: 400_000, projected_annual_net_profit: 900_000 }),
    ).toEqual({
      total_project_cost: "sourcesMismatch",
      projected_annual_net_profit: "profitNotLess",
    });
  });

  it("asks for a note when the exit strategy is other", () => {
    expect(messages({ ...valid, exit_strategy: "other" })).toEqual({
      exit_strategy_note: "noteRequired",
    });
    expect(toFinanceChanges(schema.parse(valid)).exit_strategy_note).toBeNull();
  });
});

describe("fund share and rule hints", () => {
  it("rounds the share to two decimals and ignores empty input", () => {
    expect(sharePercent(1, 3)).toBe(33.33);
    expect(sharePercent(Number.NaN, 100)).toBeNull();
    expect(sharePercent(10, 0)).toBeNull();
  });

  it("warns about a 55% share, a loan and a long term", () => {
    const hints = ruleHints(
      {
        financing_type: "loan",
        requested_amount: 550_000,
        own_contribution: 450_000,
        total_project_cost: 1_000_000,
        investment_term_months: 96,
      },
      parameters,
    );

    expect(hints.map((hint) => [hint.code, hint.passed, hint.actual])).toEqual([
      ["R-002", false, "loan"],
      ["R-003", false, 55],
      ["R-004", false, 96],
    ]);
  });

  it("passes the rules within the profile limits and skips missing numbers", () => {
    const hints = ruleHints(
      {
        financing_type: "equity",
        requested_amount: 490_000,
        own_contribution: Number.NaN,
        total_project_cost: 1_000_000,
        investment_term_months: Number.NaN,
      },
      parameters,
    );

    expect(hints.map((hint) => [hint.code, hint.passed])).toEqual([
      ["R-002", true],
      ["R-003", true],
    ]);
  });

  it("checks the amount limits and the own contribution against the profile", () => {
    const limits = {
      min_investment_amount: 200_000,
      max_investment_amount: 20_000_000,
      min_own_contribution_percent: 51,
    };
    const input = {
      financing_type: "equity",
      requested_amount: 199_999,
      own_contribution: 509_990,
      total_project_cost: 1_000_000,
      investment_term_months: 60,
    };
    const passed = (changes: object) =>
      ruleHints({ ...input, ...changes }, limits).map((hint) => [hint.code, hint.passed]);

    expect(passed({})).toEqual([
      ["R-007", false],
      ["R-008", true],
      ["R-009", false],
    ]);
    expect(passed({ requested_amount: 200_000, own_contribution: 510_000 })).toEqual([
      ["R-007", true],
      ["R-008", true],
      ["R-009", true],
    ]);
    expect(passed({ requested_amount: 20_000_001, own_contribution: Number.NaN })).toEqual([
      ["R-007", true],
      ["R-008", false],
    ]);
  });
});
