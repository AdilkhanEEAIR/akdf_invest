import { describe, expect, it } from "vitest";
import { deadlineOf } from "./deadline";

const now = new Date("2026-12-12T10:00:00Z");

describe("deadlineOf", () => {
  it("counts the days left and warns under ten days", () => {
    expect(deadlineOf("2027-02-12T10:00:00Z", now)).toEqual({ days: 62, state: "ok" });
    expect(deadlineOf("2026-12-21T09:00:00Z", now)).toEqual({ days: 9, state: "warning" });
    expect(deadlineOf("2026-12-12T12:00:00Z", now)).toEqual({ days: 1, state: "warning" });
  });

  it("marks a passed deadline as overdue", () => {
    expect(deadlineOf("2026-12-09T10:00:00Z", now)).toEqual({ days: 3, state: "overdue" });
  });
});
