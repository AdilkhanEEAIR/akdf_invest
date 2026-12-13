"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import { deadlineOf } from "../lib/deadline";

const tones = {
  ok: "bg-sunken text-fg-muted",
  warning: "bg-warning-soft text-fg-warning",
  overdue: "bg-danger-soft text-fg-danger",
} as const;

export function DeadlineBadge({ dueAt, now }: { dueAt: string | null; now: Date }) {
  const t = useTranslations("entities.application.deadline");
  if (!dueAt) {
    return null;
  }
  const deadline = deadlineOf(dueAt, now);
  return (
    <span
      data-deadline={deadline.state}
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        tones[deadline.state],
      )}
    >
      {t(deadline.state === "overdue" ? "overdue" : "left", { days: deadline.days })}
    </span>
  );
}
