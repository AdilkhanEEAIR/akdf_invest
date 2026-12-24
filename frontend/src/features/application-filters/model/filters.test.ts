import { describe, expect, it } from "vitest";
import { hasFilters, readFilters, toApplicationQuery, writeFilters } from "./filters";

describe("application filters", () => {
  it("reads the address and writes it back without empty values", () => {
    const values = readFilters(
      new URLSearchParams(
        "status=in_review&q=склад&overdue=1&stage_overdue=1&mine=1&page=3&sort=-requested_amount",
      ),
    );

    expect(values).toMatchObject({
      status: "in_review",
      q: "склад",
      overdue: true,
      stage_overdue: true,
      mine: true,
      page: 3,
    });
    expect(writeFilters(values)).toBe(
      "status=in_review&q=%D1%81%D0%BA%D0%BB%D0%B0%D0%B4&sort=-requested_amount&overdue=1&stage_overdue=1&mine=1&page=3",
    );
    expect(readFilters(new URLSearchParams("page=abc")).page).toBe(1);
  });

  it("turns the address into an API query", () => {
    const values = readFilters(
      new URLSearchParams("rule_overall=not_eligible&stage_overdue=1&mine=1&q=%20%20"),
    );

    expect(toApplicationQuery(values, "u1")).toEqual({
      page: 1,
      page_size: 20,
      rule_overall: "not_eligible",
      stage_overdue: true,
      assigned_analyst_id: "u1",
    });
    expect(toApplicationQuery(values, null).assigned_analyst_id).toBeUndefined();
  });

  it("does not count sorting and paging as filters", () => {
    expect(hasFilters(readFilters(new URLSearchParams("sort=decision_due_at&page=2")))).toBe(false);
    expect(hasFilters(readFilters(new URLSearchParams("overdue=1")))).toBe(true);
    expect(hasFilters(readFilters(new URLSearchParams("stage_overdue=1")))).toBe(true);
  });
});
