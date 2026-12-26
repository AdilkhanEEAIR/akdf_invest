import { describe, expect, it } from "vitest";
import { addDays, afterWorkdays, dayFormat, isoDay } from "./day";

describe("days", () => {
  it("moves across the end of a month and a year", () => {
    expect(isoDay(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("skips weekends", () => {
    expect(afterWorkdays("2026-12-25", 1)).toBe("2026-12-28");
    expect(afterWorkdays("2026-12-26", 5)).toBe("2027-01-01");
  });

  it("shows the same day in every time zone", () => {
    expect(dayFormat("ru", { day: "numeric", month: "long" })("2027-01-13")).toBe("13 января");
  });
});
