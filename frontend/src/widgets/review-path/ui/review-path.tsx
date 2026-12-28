"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import {
  termShare,
  useStages,
  type RouteStage,
  type StageRecord,
  type Stages,
} from "@/entities/application";
import { cn, dateTimeFormat } from "@/shared/lib";
import { Skeleton, Stepper, surfaceClass, wellClass, type StepperState } from "@/shared/ui";

type StepState = "passed" | "current" | "overdue" | "paused" | "future" | "closed";

interface Step {
  stage: RouteStage;
  state: StepState;
  record: StageRecord | null;
}

function lastRecordOf(items: StageRecord[], code: string): StageRecord | null {
  const matching = items.filter((item) => item.code === code);
  return matching.at(-1) ?? null;
}

export function stepsOf(stages: Stages): Step[] {
  const currentCode = stages.current?.code ?? null;
  const currentIndex = stages.route.findIndex((stage) => stage.code === currentCode);
  return stages.route.map((stage, index) => {
    const record = lastRecordOf(stages.items, stage.code);
    if (currentIndex >= 0 && index === currentIndex) {
      if (record?.paused_at) {
        return { stage, state: "paused", record };
      }
      return { stage, state: record?.is_overdue ? "overdue" : "current", record };
    }
    if (currentIndex >= 0 && index < currentIndex) {
      return { stage, state: "passed", record };
    }
    if (currentIndex < 0 && record) {
      return { stage, state: record.outcome === "passed" ? "passed" : "closed", record };
    }
    return { stage, state: "future", record: null };
  });
}

const looks: Record<StepState, StepperState> = {
  passed: "done",
  current: "current",
  overdue: "late",
  paused: "paused",
  future: "ahead",
  closed: "closed",
};

function isActive(state: StepState): boolean {
  return state === "current" || state === "overdue" || state === "paused";
}

function shareOf({ record, state }: Step, now: Date): number | undefined {
  return record && (state === "current" || state === "paused")
    ? termShare(record.started_at, record.due_at, now)
    : undefined;
}

export function ReviewPath({
  applicationId,
  actions,
}: {
  applicationId: string;
  actions?: ReactNode;
}) {
  const t = useTranslations("widgets.review-path");
  const locale = useLocale();
  const stages = useStages(applicationId);
  const titleId = useId();
  const [now] = useState(() => new Date());
  const date = dateTimeFormat(locale, { day: "numeric", month: "short" });

  if (stages.isPending) {
    return <Skeleton className="h-28 w-full rounded-xl" />;
  }
  if (stages.isError || stages.data.route.length === 0) {
    return null;
  }
  const steps = stepsOf(stages.data);
  const returned = stages.data.items.filter((item) => item.outcome === "returned").at(-1);

  function detail({ record, state, stage }: Step): string {
    switch (state) {
      case "passed":
        return record?.finished_at
          ? t("passedOn", { date: date.format(new Date(record.finished_at)) })
          : t("passed");
      case "closed":
        return t("closed");
      case "current":
        return record ? t("dueOn", { date: date.format(new Date(record.due_at)) }) : t("current");
      case "overdue":
        return record
          ? t("overdueSince", { date: date.format(new Date(record.due_at)) })
          : t("overdue");
      case "paused":
        return t("paused");
      case "future":
        return t("workingDays", { days: stage.working_days });
    }
  }

  return (
    <section
      aria-labelledby={titleId}
      className={cn(surfaceClass, "flex flex-col gap-5 p-5 @min-[48rem]:px-7 @min-[48rem]:py-6")}
    >
      <h2 id={titleId} className="sr-only">
        {t("title")}
      </h2>
      <Stepper
        items={steps.map((step) => ({
          key: step.stage.code,
          state: looks[step.state],
          share: shareOf(step, now),
          name: step.stage.name,
          note: (
            <>
              <span className="sr-only">{t(`states.${step.state}`)}, </span>
              {detail(step)}
              {isActive(step.state) ? (
                <span className="block">
                  {t(step.stage.status === "committee" ? "byBoard" : "byAnalyst")}
                </span>
              ) : null}
            </>
          ),
        }))}
      />
      {returned?.note ? (
        <p className={cn(wellClass, "text-sm text-fg")}>
          {t("lastReturn", { stage: returned.name, note: returned.note })}
        </p>
      ) : null}
      {actions}
    </section>
  );
}
