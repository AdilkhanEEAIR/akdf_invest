"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn, dateTimeFormat } from "@/shared/lib";
import { DEADLINE_WARNING_DAYS, STAGE_WARNING_DAYS, deadlineOf } from "../lib/deadline";
import type { CurrentStage } from "../model/schema";

const tones = {
  ok: "text-fg-muted",
  warning: "text-fg-warning",
  overdue: "text-fg-danger",
} as const;

const line = "text-sm font-medium whitespace-nowrap";

interface StageDueProps {
  stage: CurrentStage | null | undefined;
  decisionDueAt: string | null;
  now: Date;
}

export function StageDue({ stage, decisionDueAt, now }: StageDueProps) {
  const t = useTranslations("entities.application.due");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { day: "numeric", month: "short" });

  if (stage?.is_paused) {
    return (
      <span data-due="paused" className={cn(line, tones.warning)}>
        {t("waiting")}
      </span>
    );
  }
  const stageDue = stage?.due_at ?? null;
  const dueAt = stageDue ?? decisionDueAt;
  if (!dueAt) {
    return null;
  }
  const kind = stageDue ? "stage" : "decision";
  const deadline = deadlineOf(dueAt, now, stageDue ? STAGE_WARNING_DAYS : DEADLINE_WARNING_DAYS);
  const overdue = deadline.state === "overdue" || (stageDue !== null && stage?.is_overdue === true);

  return (
    <span
      data-due={overdue ? "overdue" : deadline.state}
      className={cn(line, tones[overdue ? "overdue" : deadline.state])}
    >
      {overdue
        ? t(`${kind}Overdue`, {
            days: Math.max(deadline.state === "overdue" ? deadline.days : 1, 1),
          })
        : t(kind, { date: date.format(new Date(dueAt)) })}
    </span>
  );
}
