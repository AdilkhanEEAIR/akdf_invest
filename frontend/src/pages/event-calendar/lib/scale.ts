import type { CalendarEvent } from "@/entities/calendar-event";
import { daysBetween } from "./month";

export interface ScaleRow {
  id: string;
  events: CalendarEvent[];
}

export interface ScaleRun {
  from: number;
  width: number;
}

export function scaleRows(events: CalendarEvent[]): ScaleRow[] {
  const rows = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    rows.set(event.application_id, [...(rows.get(event.application_id) ?? []), event]);
  }
  return [...rows].map(([id, own]) => ({ id, events: own }));
}

export function place(day: string, from: string, to: string): number {
  const share = (daysBetween(from, day) + 0.5) / (daysBetween(from, to) + 1);
  return Math.min(Math.max(share, 0), 1) * 100;
}

function run(start: number, end: number): ScaleRun | null {
  return end > start ? { from: start, width: end - start } : null;
}

export function scaleRuns(
  events: CalendarEvent[],
  today: string,
  from: string,
  to: string,
): { left: ScaleRun | null; late: ScaleRun | null } {
  const now = place(today, from, to);
  const final = events.at(-1);
  const overdue = events.find((event) => event.is_overdue);
  return {
    left: final ? run(now, place(final.day, from, to)) : null,
    late: overdue ? run(place(overdue.day, from, to), now) : null,
  };
}
