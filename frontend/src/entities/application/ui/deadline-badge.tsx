"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import { deadlineOf } from "../lib/deadline";

const tones = {
  ok: "bg-muted text-muted-foreground",
  warning: "bg-amber-100 text-amber-900",
  overdue: "bg-red-100 text-red-900",
} as const;

export function DeadlineBadge({ dueAt, now }: { dueAt: string | null; now: Date }) {
  const t = useTranslations("entities.application.deadline");
  if (!dueAt) {
    return null;
  }
  const deadline = deadlineOf(dueAt, now);
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", tones[deadline.state])}>
      {t(deadline.state === "overdue" ? "overdue" : "left", { days: deadline.days })}
    </span>
  );
}
