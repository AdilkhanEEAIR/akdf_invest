"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { deadlineOf, TermLine, type Task } from "@/entities/application";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
import { coverLinkClass, liftClass, riseStyle, surfaceClass } from "@/shared/ui";

type ReasonKind = Task["reasons"][number]["kind"];

const SHOWN_REASONS = 2;

const tones = {
  overdue: "text-fg-danger",
  today: "text-fg-warning",
  week: "text-fg",
  later: "text-fg-muted",
} as const;

const tabs: Partial<Record<ReasonKind, string>> = {
  documents: "documents",
  contact: "contacts",
};

interface TaskCardProps {
  task: Task;
  now: Date;
  index: number;
}

export function TaskCard({ task, now, index }: TaskCardProps) {
  const t = useTranslations("pages.my-tasks");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { day: "numeric", month: "short" });
  const lead = task.reasons[0]?.kind;
  const tab = lead ? tabs[lead] : undefined;
  const overdue = task.group === "overdue";
  const reasonText = (reason: Task["reasons"][number]) => {
    if (reason.kind === "contact") {
      return t("reasons.contact", { step: reason.text ?? "", others: reason.count - 1 });
    }
    if (reason.kind === "stage") {
      return t(overdue ? "reasons.stageOverdue" : "reasons.stage");
    }
    return t(`reasons.${reason.kind}`, { count: reason.count });
  };
  let due = t("due.until", { date: date.format(new Date(task.due_at)) });
  if (overdue) {
    due = t("due.overdue", { days: Math.max(deadlineOf(task.due_at, now).days, 1) });
  } else if (task.group === "today") {
    due = t("due.today");
  }

  return (
    <li className="rise flex min-w-0" style={riseStyle(index)}>
      <article
        data-group={task.group}
        className={cn(surfaceClass, liftClass, "group relative flex w-full min-w-0 flex-col")}
      >
        <div className="flex flex-1 flex-col gap-4 p-5">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
            <span className="text-fg-muted tabular-nums">{task.number}</span>
            <span data-due={task.group} className={cn("font-semibold", tones[task.group])}>
              {due}
            </span>
          </p>
          <div className="flex min-h-19 min-w-0 flex-col gap-1">
            <Link
              href={`/analyst/applications/${task.application_id}${tab ? `?tab=${tab}` : ""}`}
              className={cn(
                coverLinkClass,
                "line-clamp-2 text-lg leading-7 font-semibold break-words text-fg",
              )}
            >
              {task.title ?? task.number ?? t("untitled")}
            </Link>
            <p className="truncate text-sm text-fg-muted">
              {[
                task.organization_name,
                task.instead_of ? t("instead", { name: task.instead_of }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="mt-auto flex flex-col gap-2">
            <p className="text-sm text-fg">{task.stage_name}</p>
            <TermLine
              startedAt={task.stage_started_at}
              dueAt={task.due_at}
              now={now}
              overdue={overdue}
              order={index}
            />
          </div>
        </div>
        <div className="flex min-h-18 items-center justify-between gap-4 border-t border-line px-5 py-3">
          <ul className="flex min-w-0 flex-col text-sm leading-6 font-medium text-fg">
            {task.reasons.slice(0, SHOWN_REASONS).map((reason) => (
              <li key={reason.kind} className="line-clamp-1 break-words">
                {reasonText(reason)}
              </li>
            ))}
          </ul>
          <ArrowRight
            aria-hidden="true"
            className="size-5 shrink-0 text-fg-muted transition-[translate,color] duration-(--duration-lift) ease-out group-hover:translate-x-1 group-hover:text-fg-brand motion-reduce:group-hover:translate-x-0"
          />
        </div>
      </article>
    </li>
  );
}
