"use client";

import {
  Check,
  ChevronDown,
  CirclePause,
  Clock,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import {
  StageProgress,
  useStages,
  type RouteStage,
  type StageRecord,
  type Stages,
} from "@/entities/application";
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
  future: "border border-line text-fg-muted",
  closed: "bg-sunken text-fg-muted",
};

const names: Record<StepState, string> = {
  passed: "text-fg",
  current: "font-semibold text-fg-brand",
  overdue: "font-semibold text-fg-danger",
  paused: "font-semibold text-fg-warning",
  future: "text-fg-muted",
  closed: "text-fg",
};

const icons: Partial<Record<StepState, LucideIcon>> = {
  passed: Check,
  current: Clock,
  overdue: TriangleAlert,
  paused: CirclePause,
};

function isActive(state: StepState): boolean {
  return state === "current" || state === "overdue" || state === "paused";
}

function Marker({ state, number }: { state: StepState; number: number }) {
  const Icon = icons[state];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        markers[state],
      )}
    >
      {Icon ? <Icon className="size-3.5" /> : number}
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
  const detailsId = useId();
  const [open, setOpen] = useState(false);
  const date = dateTimeFormat(locale, { day: "numeric", month: "short" });

  if (stages.isPending) {
    return <Skeleton className="h-12 w-full" />;
  }
  if (stages.isError || stages.data.route.length === 0) {
    return null;
  }
  const steps = stepsOf(stages.data);
  const returned = stages.data.items.filter((item) => item.outcome === "returned").at(-1);

  function lineNote({ record, state }: Step): string {
    if (state === "paused") {
      return `, ${t("linePaused")}`;
    }
    if (record && (state === "current" || state === "overdue")) {
      const due = date.format(new Date(record.due_at));
      return `, ${t(state === "overdue" ? "lineOverdue" : "lineDue", { date: due })}`;
    }
    return "";
  }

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
      aria-labelledby={`${detailsId}-title`}
      className="flex flex-col gap-4 border-y border-line py-4"
    >
      <h2 id={`${detailsId}-title`} className="sr-only">
        {t("title")}
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        {stages.data.current ? (
          <StageProgress stage={stages.data.current} className="w-full @min-[48rem]:hidden" />
        ) : null}
        <ol className="hidden flex-wrap items-center gap-y-2 @min-[48rem]:flex">
          {steps.map((step, index) => (
            <li
              key={step.stage.code}
              aria-current={isActive(step.state) ? "step" : undefined}
              data-state={step.state}
              className="flex items-center gap-2 text-sm"
            >
              {index > 0 ? (
                <span aria-hidden="true" className="mx-2 h-px w-4 bg-line-field @min-[80rem]:w-8" />
              ) : null}
              <Marker state={step.state} number={index + 1} />
              <span className={names[step.state]}>
                {step.stage.name}
                {lineNote(step)}
                {isActive(step.state) ? null : (
                  <span className="sr-only">, {t(`states.${step.state}`)}</span>
                )}
              </span>
            </li>
          ))}
        </ol>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={detailsId}
          className="inline-flex min-h-8 items-center gap-1 rounded text-sm font-medium text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
          onClick={() => {
            setOpen(!open);
          }}
        >
          {t(open ? "less" : "more")}
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 transition-transform duration-(--duration-fast)",
              open && "rotate-180",
            )}
          />
        </button>
      </div>
      <div id={detailsId} hidden={!open} className="flex flex-col gap-3">
        <dl className="grid gap-x-6 gap-y-3 @min-[48rem]:grid-cols-4">
          {steps.map((step) => (
            <div key={step.stage.code} className="flex flex-col gap-0.5 text-sm">
              <dt className="font-medium text-fg">{step.stage.name}</dt>
              <dd className="text-fg-muted">
                {t(`states.${step.state}`)} · {detail(step)}
              </dd>
              {isActive(step.state) ? (
                <dd className="text-fg-muted">
                  {t(step.stage.status === "committee" ? "byBoard" : "byAnalyst")}
                </dd>
              ) : null}
            </div>
          ))}
        </dl>
        {returned?.note ? (
          <p className="text-sm text-fg">
            {t("lastReturn", { stage: returned.name, note: returned.note })}
          </p>
        ) : null}
      </div>
      {actions}
    </section>
  );
}
