import type { OverviewPeriod } from "@/entities/overview";

export const periodKinds = ["month", "quarter", "year", "custom"] as const;
export type PeriodKind = (typeof periodKinds)[number];

const MONTHS: Record<Exclude<PeriodKind, "custom">, number> = { month: 1, quarter: 3, year: 12 };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface PeriodChoice {
  kind: PeriodKind;
  period: OverviewPeriod;
}

interface ReadableParams {
  get(name: string): string | null;
}

function iso(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${String(date.getFullYear())}-${month}-${String(date.getDate()).padStart(2, "0")}`;
}

export function presetPeriod(kind: Exclude<PeriodKind, "custom">, today: Date): OverviewPeriod {
  const lastDay = new Date(today.getFullYear(), today.getMonth() - MONTHS[kind] + 1, 0).getDate();
  const start = new Date(
    today.getFullYear(),
    today.getMonth() - MONTHS[kind],
    Math.min(today.getDate(), lastDay) + 1,
  );
  return { date_from: iso(start), date_to: iso(today) };
}

export function readPeriod(params: ReadableParams | null, today: Date): PeriodChoice {
  const kind = periodKinds.find((item) => item === params?.get("period")) ?? "year";
  if (kind !== "custom") {
    return { kind, period: presetPeriod(kind, today) };
  }
  const from = params?.get("from") ?? "";
  const to = params?.get("to") ?? "";
  if (!DATE.test(from) || !DATE.test(to) || from > to) {
    return { kind: "year", period: presetPeriod("year", today) };
  }
  return { kind, period: { date_from: from, date_to: to } };
}

export function writePeriod(choice: PeriodChoice): string {
  const params = new URLSearchParams({ period: choice.kind });
  if (choice.kind === "custom") {
    params.set("from", choice.period.date_from);
    params.set("to", choice.period.date_to);
  }
  return params.toString();
}
