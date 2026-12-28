import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "@/entities/calendar-event";
import { place, scaleRows, scaleRuns } from "./scale";

const FROM = "2027-01-01";
const TO = "2027-01-10";

function event(day: string, changes: Partial<CalendarEvent> = {}): CalendarEvent {
  return {
    kind: "stage",
    day,
    application_id: "a1",
    number: "APP-000001",
    title: "Малая ГЭС",
    project_id: null,
    text: null,
    is_overdue: false,
    ...changes,
  };
}

describe("scale", () => {
  it("puts a day in the middle of its share and keeps far days at the edge", () => {
    expect(place("2027-01-01", FROM, TO)).toBe(5);
    expect(place("2027-01-10", FROM, TO)).toBe(95);
    expect(place("2026-12-01", FROM, TO)).toBe(0);
    expect(place("2027-03-01", FROM, TO)).toBe(100);
  });

  it("gathers the events of one application", () => {
    const rows = scaleRows([
      event("2027-01-02"),
      event("2027-01-03", { application_id: "a2" }),
      event("2027-01-08", { kind: "decision" }),
    ]);

    expect(rows.map(({ id, events }) => [id, events.length])).toEqual([
      ["a1", 2],
      ["a2", 1],
    ]);
  });

  it("measures the time left and the delay", () => {
    const own = [event("2027-01-02", { is_overdue: true }), event("2027-01-08")];

    expect(scaleRuns(own, "2027-01-05", FROM, TO)).toEqual({
      left: { from: 45, width: 30 },
      late: { from: 15, width: 30 },
    });
    expect(scaleRuns([event("2027-01-02")], "2027-01-05", FROM, TO)).toEqual({
      left: null,
      late: null,
    });
  });
});
