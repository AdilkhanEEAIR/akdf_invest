import type { ExitPayment } from "@/entities/project-return";

function sameDay(planned: string, year: number): string {
  const [, month = "12", day = "31"] = planned.split("-");
  const last = new Date(Date.UTC(year, Number(month), 0)).getUTCDate();
  return `${String(year)}-${month}-${String(Math.min(Number(day), last)).padStart(2, "0")}`;
}

export function yearlySchedule(
  total: number,
  firstYear: number,
  count: number,
  planned: string,
): ExitPayment[] {
  const part = Math.floor(total / count);
  return Array.from({ length: count }, (_, index) => ({
    due_on: sameDay(planned, firstYear + index),
    amount: index === count - 1 ? total - part * (count - 1) : part,
  }));
}
