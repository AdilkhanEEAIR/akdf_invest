import { describe, expect, it } from "vitest";
import { presetPeriod, readPeriod, writePeriod } from "./period";

const today = new Date(2026, 11, 23);

describe("overview period", () => {
  it.each([
    ["month", "2026-11-24"],
    ["quarter", "2026-09-24"],
    ["year", "2025-12-24"],
  ] as const)("counts a %s back from today", (kind, from) => {
    expect(presetPeriod(kind, today)).toEqual({ date_from: from, date_to: "2026-12-23" });
  });

  it("does not jump over a short month", () => {
    expect(presetPeriod("month", new Date(2026, 2, 31)).date_from).toBe("2026-03-01");
  });

  it("keeps custom dates in the address", () => {
    const params = new URLSearchParams("period=custom&from=2026-01-05&to=2026-02-01");
    const choice = readPeriod(params, today);

    expect(choice.period).toEqual({ date_from: "2026-01-05", date_to: "2026-02-01" });
    expect(writePeriod(choice)).toBe(params.toString());
  });

  it.each(["", "period=custom&from=2026-02-01&to=2026-01-01", "period=custom&from=x&to=y"])(
    "falls back to a year for %s",
    (search) => {
      expect(readPeriod(new URLSearchParams(search), today).kind).toBe("year");
    },
  );
});
