import { describe, expect, it } from "vitest";
import { ruleHints } from "./rule-hints";

const parameters = {
  allowed_financing_types: ["equity"],
  max_fund_share_percent: 49,
  max_investment_term_months: 84,
  min_investment_amount: 200_000,
  max_investment_amount: 5_000_000,
  min_own_contribution_percent: 51,
};

const input = {
  financing_type: "equity",
  requested_amount: 400_000,
  own_contribution: 600_000,
  total_project_cost: 1_000_000,
  investment_term_months: 60,
};

describe("ruleHints", () => {
  it("passes a project inside every limit", () => {
    const hints = ruleHints(input, parameters);

    expect(hints.map((hint) => hint.code)).toEqual(["type", "amount", "share", "own", "term"]);
    expect(hints.every((hint) => hint.passed)).toBe(true);
  });

  it("counts how much money is missing or extra", () => {
    const hints = ruleHints(
      { ...input, requested_amount: 550_000, own_contribution: 450_000 },
      parameters,
    );
    const byCode = Object.fromEntries(hints.map((hint) => [hint.code, hint]));

    expect(byCode.share).toMatchObject({ passed: false, actual: 55, side: "max", gap: 60_000 });
    expect(byCode.own).toMatchObject({ passed: false, actual: 45, side: "min", gap: 60_000 });
  });

  it("tells a small request from a large one and a long term", () => {
    const small = ruleHints({ ...input, requested_amount: 150_000 }, parameters);
    const large = ruleHints(
      { ...input, requested_amount: 6_000_000, investment_term_months: 96 },
      parameters,
    );

    expect(small.find((hint) => hint.code === "amount")).toMatchObject({
      passed: false,
      side: "min",
      gap: 50_000,
    });
    expect(large.find((hint) => hint.code === "amount")).toMatchObject({
      side: "max",
      gap: 1_000_000,
    });
    expect(large.find((hint) => hint.code === "term")).toMatchObject({ side: "max", gap: 12 });
  });

  it("skips the rules whose numbers are not typed yet", () => {
    const hints = ruleHints(
      {
        financing_type: "loan",
        requested_amount: Number.NaN,
        own_contribution: Number.NaN,
        total_project_cost: Number.NaN,
        investment_term_months: Number.NaN,
      },
      parameters,
    );

    expect(hints).toEqual([expect.objectContaining({ code: "type", passed: false })]);
  });
});
