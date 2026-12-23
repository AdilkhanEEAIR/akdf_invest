"use client";

import { Check, CirclePause, Clock, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useStages, type RouteStage, type StageRecord, type Stages } from "@/entities/application";
import { cn, dateTimeFormat } from "@/shared/lib";
import { Skeleton } from "@/shared/ui";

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

const markers: Record<StepState, string> = {
  passed: "bg-success-soft text-fg-success",
  current: "bg-brand text-fg-on-brand",
  overdue: "bg-danger-soft text-fg-danger",
  paused: "bg-warning-soft text-fg-warning",
  future: "bg-sunken text-fg-muted",
  closed: "bg-sunken text-fg-muted",
};

function Marker({ state, number }: { state: StepState; number: number }) {
  const icon = {
    passed: <Check aria-hidden="true" className="size-4" />,
    overdue: <TriangleAlert aria-hidden="true" className="size-4" />,
    paused: <CirclePause aria-hidden="true" className="size-4" />,
    current: <Clock aria-hidden="true" className="size-4" />,
  } as const;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
        markers[state],
      )}
    >
      {state === "future" || state === "closed" ? number : icon[state]}
    </span>
  );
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
  const date = dateTimeFormat(locale, { day: "numeric", month: "short" });

  if (stages.isPending) {
    return <Skeleton className="h-24 w-full rounded-2xl" />;
  }
  if (stages.isError || stages.data.route.length === 0) {
    return null;
  }
  const steps = stepsOf(stages.data);
  const returned = stages.data.items.filter((item) => item.outcome === "returned").at(-1);

  function detail(step: Step): string {
    const { record, state, stage } = step;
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
      aria-labelledby="review-path-title"
      className="flex flex-col gap-4 rounded-2xl border-2 border-line-card bg-surface p-5 shadow-sm"
    >
      <h2 id="review-path-title" className="text-base font-semibold text-fg">
        {t("title")}
      </h2>
      <ol className="flex flex-col gap-3 md:grid md:auto-cols-fr md:grid-flow-col md:gap-4">
        {steps.map((step, index) => {
          const active =
            step.state === "current" || step.state === "overdue" || step.state === "paused";
          return (
            <li
              key={step.stage.code}
              aria-current={active ? "step" : undefined}
              data-state={step.state}
              className={cn(
                "flex items-start gap-3 rounded-xl p-2 md:flex-col md:gap-2",
                active && "bg-brand-subtle",
              )}
            >
              <Marker state={step.state} number={index + 1} />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span
                  className={cn(
                    "text-sm font-semibold",
                    step.state === "future" ? "text-fg-muted" : "text-fg",
                  )}
                >
                  {step.stage.name}
                </span>
                <span
                  className={cn(
                    "text-xs",
                    step.state === "overdue" ? "font-medium text-fg-danger" : "text-fg-muted",
                    step.state === "paused" && "font-medium text-fg-warning",
                  )}
                >
                  {t(`states.${step.state}`)} · {detail(step)}
                </span>
                {active ? (
                  <span className="text-xs text-fg-muted">
                    {t(step.stage.status === "committee" ? "byBoard" : "byAnalyst")}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {returned?.note ? (
        <p className="rounded-xl bg-sunken px-3 py-2 text-sm text-fg-muted">
          {t("lastReturn", { stage: returned.name, note: returned.note })}
        </p>
      ) : null}
      {actions ? (
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">{actions}</div>
      ) : null}
    </section>
  );
}
