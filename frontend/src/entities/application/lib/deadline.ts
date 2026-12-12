const DAY_MS = 24 * 60 * 60 * 1000;
export const DEADLINE_WARNING_DAYS = 10;

export type DeadlineState = "ok" | "warning" | "overdue";

export interface Deadline {
  days: number;
  state: DeadlineState;
}

export function deadlineOf(dueAt: string, now: Date): Deadline {
  const left = Math.ceil((new Date(dueAt).getTime() - now.getTime()) / DAY_MS);
  if (left < 0) {
    return { days: -left, state: "overdue" };
  }
  return { days: left, state: left < DEADLINE_WARNING_DAYS ? "warning" : "ok" };
}
