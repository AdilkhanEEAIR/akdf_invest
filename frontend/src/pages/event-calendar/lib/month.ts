const DAY_MS = 86_400_000;
const WEEK = 7;
const MONTH_PATTERN = /^20\d{2}-(0[1-9]|1[0-2])$/;

function utc(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function localDay(now: Date): string {
  return iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export function readMonth(value: string | null | undefined, today: string): string {
  return value && MONTH_PATTERN.test(value) ? value : today.slice(0, 7);
}

export function shiftMonth(month: string, step: number): string {
  const first = utc(`${month}-01`);
  first.setUTCMonth(first.getUTCMonth() + step);
  return iso(first).slice(0, 7);
}

export function monthWeeks(month: string): string[][] {
  const first = utc(`${month}-01`);
  const lead = (first.getUTCDay() + WEEK - 1) % WEEK;
  const length = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const rows = Math.ceil((lead + length) / WEEK);
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: WEEK }, (__, column) =>
      iso(new Date(first.getTime() + (row * WEEK + column - lead) * DAY_MS)),
    ),
  );
}

export function isWeekend(day: string): boolean {
  return [0, 6].includes(utc(day).getUTCDay());
}

export function dayDate(day: string): Date {
  return utc(day);
}

export function monthEnd(month: string): string {
  return iso(new Date(utc(`${shiftMonth(month, 1)}-01`).getTime() - DAY_MS));
}

export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / DAY_MS);
}

export function daysOf(from: string, to: string): string[] {
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, index) =>
    iso(new Date(utc(from).getTime() + index * DAY_MS)),
  );
}
