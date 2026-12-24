"use client";

import { CirclePause, Clock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn, dateTimeFormat } from "@/shared/lib";
import { DEADLINE_WARNING_DAYS, STAGE_WARNING_DAYS, deadlineOf } from "../lib/deadline";
import type { CurrentStage } from "../model/schema";

const tones = {
  ok: "bg-sunken text-fg-muted",
  warning: "bg-warning-soft text-fg-warning",
  overdue: "bg-danger-soft text-fg-danger",
} as const;

const pill =
  "inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-medium whitespace-nowrap";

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
      <span data-due="paused" className={cn(pill, tones.warning)}>
        <CirclePause aria-hidden="true" className="size-3.5 shrink-0" />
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
      className={cn(pill, tones[overdue ? "overdue" : deadline.state])}
    >
      <Clock aria-hidden="true" className="size-3.5 shrink-0" />
      {overdue
        ? t(`${kind}Overdue`, {
            days: Math.max(deadline.state === "overdue" ? deadline.days : 1, 1),
          })
        : t(kind, { date: date.format(new Date(dueAt)) })}
    </span>
  );
}
