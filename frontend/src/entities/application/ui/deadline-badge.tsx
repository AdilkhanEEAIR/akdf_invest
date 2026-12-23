"use client";

import { Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import { DEADLINE_WARNING_DAYS, deadlineOf } from "../lib/deadline";

const tones = {
  ok: "bg-sunken text-fg-muted",
  warning: "bg-warning-soft text-fg-warning",
  overdue: "bg-danger-soft text-fg-danger",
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
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-medium whitespace-nowrap",
        tones[deadline.state],
      )}
    >
      <Clock aria-hidden="true" className="size-3.5 shrink-0" />
      {t(deadline.state === "overdue" ? "overdue" : "left", { days: deadline.days })}
    </span>
  );
}
