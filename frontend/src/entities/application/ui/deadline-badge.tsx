"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import { DEADLINE_WARNING_DAYS, deadlineOf } from "../lib/deadline";

const tones = {
  ok: "text-fg-muted",
  warning: "text-fg-warning",
  overdue: "text-fg-danger",
} as const;

export function DeadlineBadge({
  dueAt,
  now,
  warningDays = DEADLINE_WARNING_DAYS,
}: {
  dueAt: string | null;
  now: Date;
  warningDays?: number;
}) {
  const t = useTranslations("entities.application.deadline");
  if (!dueAt) {
    return null;
  }
  const deadline = deadlineOf(dueAt, now, warningDays);
  return (
    <span
      data-deadline={deadline.state}
      className={cn("text-sm font-medium whitespace-nowrap", tones[deadline.state])}
    >
      {t(deadline.state === "overdue" ? "overdue" : "left", { days: deadline.days })}
    </span>
  );
}
