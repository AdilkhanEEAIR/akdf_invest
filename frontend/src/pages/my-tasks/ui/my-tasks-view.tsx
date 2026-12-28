"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useTasks, type Task, type TaskList } from "@/entities/application";
import { useSubstitutions } from "@/entities/substitution";
import { Link } from "@/shared/i18n";
import {
  buttonVariants,
  EmptyState,
  ErrorState,
  PageHeader,
  Segmented,
  Skeleton,
} from "@/shared/ui";
import { TaskCard } from "./task-card";

const groups = ["overdue", "today", "free", "week", "later"] as const;
type Group = (typeof groups)[number];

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

function groupOf(task: Task): Group {
  return isFree(task) ? "free" : task.group;
}

function Tasks({ data }: { data: TaskList }) {
  const t = useTranslations("pages.my-tasks");
  const [now] = useState(() => new Date());
  const [chosen, setChosen] = useState<Group | "all">("all");
  const filled = groups
    .map((group) => ({ group, items: data.items.filter((task) => groupOf(task) === group) }))
    .filter(({ items }) => items.length > 0);
  const active = filled.some(({ group }) => group === chosen) ? chosen : "all";
  const shown = filled
    .filter(({ group }) => active === "all" || group === active)
    .flatMap(({ items }) => items);

  return (
    <div className="flex flex-col gap-5">
      {filled.length > 1 ? (
        <Segmented
          label={t("filter")}
          value={active}
          options={[
            { id: "all", label: `${t("all")} ${String(data.items.length)}` },
            ...filled.map(({ group, items }) => ({
              id: group,
              label: `${t(`groups.${group}`)} ${String(items.length)}`,
            })),
          ]}
          onChange={setChosen}
        />
      ) : null}
      <ul
        key={active}
        aria-label={t("title")}
        className="grid auto-rows-fr gap-4 @min-[44rem]:grid-cols-2 @min-[76rem]:grid-cols-3"
      >
        {shown.map((task, index) => (
          <TaskCard key={task.application_id} task={task} now={now} index={index} />
        ))}
      </ul>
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
        <p className="rounded-xl border border-line bg-surface px-5 py-3.5 text-sm text-fg">
          {t("replacing", { names: replaced.map((person) => person.full_name).join(", ") })}
        </p>
      ) : null}
      {tasks.isPending ? (
        <div
          role="status"
          aria-busy="true"
          className="grid gap-4 @min-[44rem]:grid-cols-2 @min-[76rem]:grid-cols-3"
        >
          <span className="sr-only">{t("loading")}</span>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-72 w-full rounded-xl" />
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
      {tasks.data && tasks.data.items.length > 0 ? <Tasks data={tasks.data} /> : null}
    </>
  );
}
