"use client";

import { Clock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { deadlineOf, useTasks, type Task, type TaskList } from "@/entities/application";
import { useSubstitutions } from "@/entities/substitution";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
import { buttonVariants, EmptyState, ErrorState, PageHeader, Skeleton } from "@/shared/ui";

const groups = ["overdue", "today", "free", "week", "later"] as const;
type Group = (typeof groups)[number];

const tones = {
  overdue: "bg-danger-soft text-fg-danger",
  today: "bg-warning-soft text-fg-warning",
  week: "bg-sunken text-fg-muted",
  later: "bg-sunken text-fg-muted",
} as const;

const tabs: Partial<Record<Task["reasons"][number]["kind"], string>> = {
  documents: "documents",
  contact: "contacts",
};

function isFree(task: Task): boolean {
  return task.reasons.some((reason) => reason.kind === "unassigned");
}

function TaskDue({ task, now }: { task: Task; now: Date }) {
  const t = useTranslations("pages.my-tasks.due");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { day: "numeric", month: "short" });

  return (
    <span
      data-due={task.group}
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-medium whitespace-nowrap",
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

function TaskRow({ task, now, primary }: { task: Task; now: Date; primary: boolean }) {
  const t = useTranslations("pages.my-tasks");
  const title = task.title ?? task.number ?? t("untitled");
  const lead = task.reasons[0]?.kind;
  const tab = lead ? tabs[lead] : undefined;
  const href = `/analyst/applications/${task.application_id}${tab ? `?tab=${tab}` : ""}`;
  const reasons = task.reasons.flatMap((reason) => {
    if (reason.kind === "unassigned") {
      return [];
    }
    if (reason.kind === "contact") {
      return [t("reasons.contact", { step: reason.text ?? "", others: reason.count - 1 })];
    }
    return reason.kind === "stage"
      ? [t(task.group === "overdue" ? "reasons.stageOverdue" : "reasons.stage")]
      : [t(`reasons.${reason.kind}`, { count: reason.count })];
  });

  return (
    <li className="grid gap-x-6 gap-y-3 border-t border-line py-4 @min-[48rem]:grid-cols-[11rem_minmax(0,1fr)_auto] @min-[48rem]:items-start">
      <TaskDue task={task} now={now} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link
          href={href}
          className="w-fit max-w-full rounded-sm font-semibold break-words text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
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
        {reasons.length > 0 ? <p className="text-sm text-fg">{reasons.join(" · ")}</p> : null}
      </div>
      <Link
        href={href}
        aria-label={t("openTitle", { title })}
        className={buttonVariants({
          variant: primary ? "default" : "outline",
          className: "w-full @min-[48rem]:w-auto",
        })}
      >
        {t("open")}
      </Link>
    </li>
  );
}

function useLead(data: TaskList | undefined): string | undefined {
  const t = useTranslations("pages.my-tasks.lead");
  if (!data) {
    return undefined;
  }
  const free = data.items.filter(isFree).length;
  const own = data.items.length - free;
  const late = data.items.filter((task) => !isFree(task) && task.group === "overdue").length;
  const parts = [
    own > 0 ? t("own", { count: own }) : null,
    late > 0 ? t("overdue", { count: late }) : null,
    free > 0 ? t(own > 0 ? "free" : "freeOnly", { count: free }) : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

function Groups({ data }: { data: TaskList }) {
  const t = useTranslations("pages.my-tasks");
  const [now] = useState(() => new Date());
  const byGroup = (group: Group) =>
    data.items.filter((task) =>
      group === "free" ? isFree(task) : !isFree(task) && task.group === group,
    );
  const first = groups.flatMap(byGroup)[0];

  return (
    <div className="flex flex-col gap-10">
      {groups.map((group) => {
        const items = byGroup(group);
        return items.length === 0 ? null : (
          <section key={group} aria-labelledby={`tasks-${group}`} data-group={group}>
            <h2
              id={`tasks-${group}`}
              className="flex items-center gap-2 pb-3 text-lg font-semibold text-fg"
            >
              {t(`groups.${group}`)}
              <span className="min-w-7 rounded-full bg-sunken px-2 py-0.5 text-center text-xs font-medium text-fg-muted tabular-nums">
                {items.length}
              </span>
            </h2>
            <ul className="flex flex-col border-b border-line">
              {items.map((task) => (
                <TaskRow key={task.application_id} task={task} now={now} primary={task === first} />
              ))}
            </ul>
          </section>
        );
      })}
      {data.total > data.items.length ? (
        <p className="text-sm text-fg-muted">
          {t("more", { shown: data.items.length, total: data.total })}
        </p>
      ) : null}
    </div>
  );
}

export function MyTasksView() {
  const t = useTranslations("pages.my-tasks");
  const tasks = useTasks();
  const lead = useLead(tasks.data);
  const replaced = useSubstitutions(null).data?.replacing ?? [];

  return (
    <>
      <PageHeader title={t("title")} description={lead} />
      {replaced.length > 0 ? (
        <p className="rounded-lg bg-info-soft px-4 py-3 text-sm text-fg-info">
          {t("replacing", { names: replaced.map((person) => person.full_name).join(", ") })}
        </p>
      ) : null}
      {tasks.isPending ? (
        <div role="status" aria-busy="true" className="flex flex-col gap-4">
          <span className="sr-only">{t("loading")}</span>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : null}
      {tasks.isError ? (
        <ErrorState
          error={tasks.error}
          onRetry={() => {
            void tasks.refetch();
          }}
        />
      ) : null}
      {tasks.data?.items.length === 0 ? (
        <EmptyState
          title={t("empty")}
          description={t("emptyHint")}
          action={
            <Link href="/analyst/pipeline" className={buttonVariants({ variant: "outline" })}>
              {t("openBoard")}
            </Link>
          }
        />
      ) : null}
      {tasks.data && tasks.data.items.length > 0 ? <Groups data={tasks.data} /> : null}
    </>
  );
}
