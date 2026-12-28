"use client";

import {
  CalendarClock,
  Clock,
  FileCheck2,
  MessageSquareReply,
  PhoneCall,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { deadlineOf, type Task } from "@/entities/application";
import { SectorPhoto } from "@/entities/reference";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
import { buttonVariants, liftClass, riseStyle, surfaceClass } from "@/shared/ui";

type ReasonKind = Task["reasons"][number]["kind"];

const tones = {
  overdue: "bg-danger-soft text-fg-danger",
  today: "bg-warning-soft text-fg-warning",
  week: "bg-surface text-fg",
  later: "bg-surface text-fg",
} as const;

const tabs: Partial<Record<ReasonKind, string>> = {
  documents: "documents",
  contact: "contacts",
};

const icons: Record<ReasonKind, LucideIcon> = {
  rework: Undo2,
  answer: MessageSquareReply,
  documents: FileCheck2,
  stage: CalendarClock,
  contact: PhoneCall,
  unassigned: Clock,
};

function TaskDue({ task, now }: { task: Task; now: Date }) {
  const t = useTranslations("pages.my-tasks.due");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { day: "numeric", month: "short" });

  return (
    <span
      data-due={task.group}
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-lg py-1 pr-2.5 pl-2 text-xs font-semibold whitespace-nowrap shadow-sm",
        tones[task.group],
      )}
    >
      <Clock aria-hidden="true" className="size-3.5 shrink-0" />
      {task.group === "overdue"
        ? t("overdue", { days: Math.max(deadlineOf(task.due_at, now).days, 1) })
        : task.group === "today"
          ? t("today")
          : t("until", { date: date.format(new Date(task.due_at)) })}
    </span>
  );
}

interface TaskCardProps {
  task: Task;
  now: Date;
  primary: boolean;
  index: number;
}

export function TaskCard({ task, now, primary, index }: TaskCardProps) {
  const t = useTranslations("pages.my-tasks");
  const title = task.title ?? task.number ?? t("untitled");
  const lead = task.reasons[0]?.kind;
  const tab = lead ? tabs[lead] : undefined;
  const href = `/analyst/applications/${task.application_id}${tab ? `?tab=${tab}` : ""}`;
  const reasonText = (reason: Task["reasons"][number]) => {
    if (reason.kind === "contact") {
      return t("reasons.contact", { step: reason.text ?? "", others: reason.count - 1 });
    }
    if (reason.kind === "stage" || reason.kind === "unassigned") {
      return t(task.group === "overdue" ? "reasons.stageOverdue" : "reasons.stage");
    }
    return t(`reasons.${reason.kind}`, { count: reason.count });
  };
  const reasons = task.reasons.filter((reason) => reason.kind !== "unassigned");

  return (
    <li className="rise flex min-w-0" style={riseStyle(index)}>
      <article
        className={cn(
          surfaceClass,
          liftClass,
          "group relative flex w-full min-w-0 flex-col overflow-hidden",
        )}
      >
        <div className="relative">
          <SectorPhoto
            sectorId={task.sector_id}
            sizes="(min-width: 1280px) 25vw, (min-width: 704px) 50vw, 100vw"
            className="h-24 w-full rounded-none"
          />
          <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2">
            <TaskDue task={task} now={now} />
            {task.number ? (
              <span className="rounded-lg bg-surface px-2 py-1 text-xs font-medium text-fg-muted tabular-nums shadow-sm">
                {task.number}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-4 p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <Link
              href={href}
              className="w-fit max-w-full text-lg leading-6 font-semibold break-words text-fg transition-colors duration-(--duration-fast) group-hover:text-fg-brand after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-line-brand"
            >
              {title}
            </Link>
            <p className="text-sm text-fg-muted">
              {[
                task.organization_name,
                task.stage_name,
                task.instead_of ? t("instead", { name: task.instead_of }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {reasons.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {reasons.map((reason) => {
                const Icon = icons[reason.kind];
                return (
                  <li key={reason.kind} className="flex items-start gap-2.5 text-sm text-fg">
                    <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-brand" />
                    <span className="min-w-0 break-words">{reasonText(reason)}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <Link
            href={href}
            aria-label={t("openTitle", { title })}
            className={buttonVariants({
              variant: primary ? "default" : "outline",
              className: "relative z-10 mt-auto w-full",
            })}
          >
            {t("open")}
          </Link>
        </div>
      </article>
    </li>
  );
}
