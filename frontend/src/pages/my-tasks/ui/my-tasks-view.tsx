"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useTasks, type Task, type TaskList } from "@/entities/application";
import { useSubstitutions } from "@/entities/substitution";
import { Link } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import {
  buttonVariants,
  CountMark,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
} from "@/shared/ui";
import { TaskCard } from "./task-card";

const groups = ["overdue", "today", "free", "week", "later"] as const;
type Group = (typeof groups)[number];

const dots: Record<Group, string> = {
  overdue: "bg-data-danger",
  today: "bg-highlight",
  free: "bg-brand",
  week: "bg-line-field",
  later: "bg-line-field",
};

const spans = [
  { section: "min-w-0", list: "" },
  { section: "min-w-0 @min-[44rem]:col-span-2", list: "@min-[44rem]:grid-cols-2" },
  {
    section: "min-w-0 @min-[44rem]:col-span-2 @min-[80rem]:col-span-3",
    list: "@min-[44rem]:grid-cols-2 @min-[80rem]:grid-cols-3",
  },
] as const;

function isFree(task: Task): boolean {
  return task.reasons.some((reason) => reason.kind === "unassigned");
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
      <div className="grid gap-x-5 gap-y-10 @min-[44rem]:grid-cols-2 @min-[80rem]:grid-cols-3">
        {groups.map((group) => {
          const items = byGroup(group);
          return items.length === 0 ? null : (
            <section
              key={group}
              aria-labelledby={`tasks-${group}`}
              data-group={group}
              className={spans[Math.min(items.length, 3) - 1]?.section}
            >
              <h2
                id={`tasks-${group}`}
                className="flex items-center gap-2.5 pb-4 text-lg font-semibold text-fg"
              >
                <span aria-hidden="true" className={cn("size-2.5 rounded-full", dots[group])} />
                {t(`groups.${group}`)}
                <CountMark value={items.length} />
              </h2>
              <ul className={cn("grid gap-5", spans[Math.min(items.length, 3) - 1]?.list)}>
                {items.map((task, index) => (
                  <TaskCard
                    key={task.application_id}
                    task={task}
                    now={now}
                    primary={task === first}
                    index={index}
                  />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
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
        <p className="rounded-2xl bg-info-soft px-4 py-3 text-sm text-fg-info">
          {t("replacing", { names: replaced.map((person) => person.full_name).join(", ") })}
        </p>
      ) : null}
      {tasks.isPending ? (
        <div
          role="status"
          aria-busy="true"
          className="grid gap-5 @min-[44rem]:grid-cols-2 @min-[80rem]:grid-cols-3"
        >
          <span className="sr-only">{t("loading")}</span>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-72 w-full rounded-2xl" />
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
