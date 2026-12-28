"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { usePipeline, type Pipeline } from "@/entities/application";
import { localizedName, useSectors } from "@/entities/reference";
import { cn } from "@/shared/lib";
import { Button, EmptyState, ErrorState, Skeleton } from "@/shared/ui";
import { PipelineCard } from "./application-card";

interface ApplicationPipelineProps {
  mine: boolean;
  now: Date;
  onShowAll?: (() => void) | undefined;
}

type Column = Pipeline["columns"][number];

function firstColumn(columns: Column[]): string | null {
  const overdue = columns.find((column) =>
    column.items.some((item) => item.current_stage?.is_overdue),
  );
  const filled = columns.find((column) => column.items.length > 0);
  return (overdue ?? filled ?? columns[0])?.key ?? null;
}

export function ApplicationPipeline({ mine, now, onShowAll }: ApplicationPipelineProps) {
  const t = useTranslations("widgets.application-pipeline");
  const locale = useLocale();
  const pipeline = usePipeline(mine);
  const sectors = useSectors();
  const [selected, setSelected] = useState<string | null>(null);

  if (pipeline.isPending) {
    return (
      <div role="status" aria-busy="true" className="flex gap-3 overflow-hidden">
        <span className="sr-only">{t("loading")}</span>
        {Array.from({ length: 4 }, (_, column) => (
          <div
            key={column}
            className={cn(
              "min-w-52 flex-1 basis-0 flex-col gap-3 rounded-2xl bg-sunken p-3",
              column === 0 ? "flex" : "hidden @min-[48rem]:flex",
            )}
          >
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-36 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-xl" />
          </div>
        ))}
      </div>
    );
  }
  if (pipeline.isError) {
    return (
      <ErrorState
        error={pipeline.error}
        onRetry={() => {
          void pipeline.refetch();
        }}
      />
    );
  }
  const columns = pipeline.data.columns;
  if (columns.every((column) => column.items.length === 0)) {
    return (
      <EmptyState
        title={t(mine ? "emptyMine" : "emptyAll")}
        action={
          mine && onShowAll ? (
            <Button type="button" variant="outline" onClick={onShowAll}>
              {t("showAll")}
            </Button>
          ) : undefined
        }
      />
    );
  }
  const sectorName = (id: string | null) => {
    const sector = sectors.data?.find((item) => item.id === id);
    return sector ? localizedName(sector, locale) : null;
  };
  const active = columns.some((column) => column.key === selected)
    ? selected
    : firstColumn(columns);

  return (
    <div className="flex flex-col gap-3">
      <div
        role="group"
        aria-label={t("columns")}
        className="flex flex-wrap gap-2 @min-[48rem]:hidden"
      >
        {columns.map((column) => (
          <button
            key={column.key}
            type="button"
            aria-pressed={column.key === active}
            onClick={() => {
              setSelected(column.key);
            }}
            className={cn(
              "inline-flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand",
              column.key === active
                ? "border-line-brand bg-brand-soft text-fg-brand"
                : "border-line-field bg-surface text-fg",
            )}
          >
            {column.title} <span className="tabular-nums opacity-80">{column.total}</span>
          </button>
        ))}
      </div>
      <div className="@min-[48rem]:overflow-x-auto @min-[48rem]:pb-2">
        <div className="flex items-start gap-3">
          {columns.map((column, position) => {
            const empty = column.items.length === 0;
            return (
              <section
                key={column.key}
                aria-labelledby={`column-${column.key}`}
                data-empty={empty || undefined}
                className={cn(
                  "min-w-0 flex-1 flex-col gap-3 rounded-3xl bg-sunken p-3 @min-[48rem]:flex",
                  column.key === active ? "flex" : "hidden",
                  empty
                    ? "@min-[48rem]:w-14 @min-[48rem]:flex-none @min-[48rem]:items-center @min-[48rem]:self-stretch @min-[48rem]:px-0"
                    : "@min-[48rem]:min-w-52 @min-[48rem]:basis-0",
                )}
              >
                <h2
                  id={`column-${column.key}`}
                  className={cn(
                    "sr-only items-center gap-2 px-1 pt-1 text-sm font-semibold text-fg @min-[48rem]:not-sr-only @min-[48rem]:flex",
                    empty && "@min-[48rem]:flex-col @min-[48rem]:px-0",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-xs text-fg-on-brand tabular-nums"
                  >
                    {position + 1}
                  </span>
                  <span
                    className={cn(
                      "min-w-0 @min-[48rem]:flex-1",
                      empty
                        ? "@min-[48rem]:rotate-180 @min-[48rem]:whitespace-nowrap @min-[48rem]:[writing-mode:vertical-rl]"
                        : "truncate",
                    )}
                  >
                    {column.title}
                  </span>
                  <span className="min-w-7 rounded-full bg-surface px-2 py-0.5 text-center text-xs text-fg-muted tabular-nums">
                    {column.total}
                  </span>
                </h2>
                {empty ? (
                  <p className="px-3 py-6 text-center text-sm text-fg-muted @min-[48rem]:hidden">
                    {t("empty")}
                  </p>
                ) : (
                  column.items.map((item, index) => (
                    <PipelineCard
                      key={item.id}
                      index={index}
                      item={item}
                      sectorName={sectorName(item.sector_id)}
                      now={now}
                    />
                  ))
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
