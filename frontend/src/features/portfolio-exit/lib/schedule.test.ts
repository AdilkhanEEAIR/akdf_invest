import { describe, expect, it } from "vitest";
import { yearlySchedule } from "./schedule";

describe("yearlySchedule", () => {
  it("gives the rounding remainder to the last payment", () => {
    expect(yearlySchedule(100_003, 2028, 4, "2031-10-01")).toEqual([
      { due_on: "2028-10-01", amount: 25_000 },
      { due_on: "2029-10-01", amount: 25_000 },
      { due_on: "2030-10-01", amount: 25_000 },
      { due_on: "2031-10-01", amount: 25_003 },
    ]);
  });

  it("keeps the last day of February", () => {
    expect(yearlySchedule(20, 2027, 2, "2028-02-29").map((row) => row.due_on)).toEqual([
      "2027-02-28",
      "2028-02-29",
    ]);
  });
});
