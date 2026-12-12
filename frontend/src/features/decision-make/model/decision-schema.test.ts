import { describe, expect, it } from "vitest";
import { createDecisionSchema, sharePercent, toDecisionPayload } from "./decision-schema";

const schema = createDecisionSchema((key) => key, { total: 1_000_000, maxShare: 49 });
const rationale = "Проект соответствует стратегии фонда.";

function messages(values: object): string[] {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe("decision schema", () => {
  it("computes the share from the amount", () => {
    expect(sharePercent(400_000, 1_000_000)).toBe(40);
    expect(sharePercent(1, 3)).toBe(33.33);
    expect(sharePercent(0, 1_000_000)).toBeNull();
  });

  it("checks the rationale, the amount and the share limit", () => {
    const approval = { outcome: "approved", rationale, approved_amount: 400_000, conditions: "" };

    expect(messages(approval)).toEqual([]);
    expect(messages({ ...approval, rationale: "Коротко" })).toEqual(["rationaleLength"]);
    expect(messages({ ...approval, approved_amount: 550_000 })).toEqual(["shareLimit"]);
    expect(messages({ ...approval, approved_amount: 2_000_000 })).toContain("amountRange");
    expect(messages({ ...approval, outcome: "rejected", approved_amount: Number.NaN })).toEqual([]);
  });

  it("sends terms only with an approval", () => {
    const values = {
      outcome: "approved" as const,
      rationale,
      approved_amount: 400_000,
      conditions: "",
    };

    expect(toDecisionPayload(values, 1_000_000)).toEqual({
      outcome: "approved",
      rationale,
      approved_amount: 400_000,
      approved_share_percent: 40,
    });
    expect(
      toDecisionPayload({ ...values, outcome: "rejected", conditions: "Нет" }, 1_000_000),
    ).toEqual({
      outcome: "rejected",
      rationale,
      conditions: "Нет",
    });
  });
});
