import { describe, expect, it } from "vitest";
import {
  daysBetween,
  daysOf,
  isWeekend,
  localDay,
  monthEnd,
  monthWeeks,
  readMonth,
  shiftMonth,
} from "./month";

describe("month", () => {
  it("starts weeks on Monday and covers the whole month", () => {
    const weeks = monthWeeks("2027-01");

    expect(weeks).toHaveLength(5);
    expect(weeks[0]?.[0]).toBe("2026-12-28");
    expect(weeks[4]?.[6]).toBe("2027-01-31");
    expect(monthWeeks("2027-02")).toHaveLength(4);
    expect(monthWeeks("2027-05")).toHaveLength(6);
  });

  it("crosses the year and ignores a broken address", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(readMonth("2027-13", "2026-12-26")).toBe("2026-12");
    expect(readMonth("9999-12", "2026-12-26")).toBe("2026-12");
    expect(readMonth("2027-03", "2026-12-26")).toBe("2027-03");
  });

  it("knows weekends and the local day", () => {
    expect(isWeekend("2026-12-26")).toBe(true);
    expect(isWeekend("2026-12-28")).toBe(false);
    expect(localDay(new Date(2026, 11, 26, 23, 30))).toBe("2026-12-26");
  });

  it("counts the days of a period", () => {
    expect(monthEnd("2027-02")).toBe("2027-02-28");
    expect(monthEnd("2026-12")).toBe("2026-12-31");
    expect(daysBetween("2026-12-28", "2027-01-02")).toBe(5);
    expect(daysBetween("2026-12-28", "2026-12-21")).toBe(-7);
    expect(daysOf("2026-12-30", "2027-01-02")).toHaveLength(4);
  });
});
