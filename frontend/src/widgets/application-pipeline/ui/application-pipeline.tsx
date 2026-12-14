"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePipeline } from "@/entities/application";
import { localizedName, useSectors } from "@/entities/reference";
import { ErrorState, LoadingState } from "@/shared/ui";
import { PipelineCard } from "./application-card";

const columnStatuses = ["submitted", "in_review", "info_requested", "committee"] as const;

function isColumnStatus(status: string): status is (typeof columnStatuses)[number] {
  return columnStatuses.some((column) => column === status);
}

export function ApplicationPipeline({ mine, now }: { mine: boolean; now: Date }) {
  const t = useTranslations("widgets.application-pipeline");
  const locale = useLocale();
  const pipeline = usePipeline(mine);
  const sectors = useSectors();

  if (pipeline.isPending) {
    return <LoadingState rows={6} />;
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
  const sectorName = (id: string | null) => {
    const sector = sectors.data?.find((item) => item.id === id);
    return sector ? localizedName(sector, locale) : null;
  };

  return (
    <div className="grid items-start gap-4 @min-[48rem]:grid-cols-2 @min-[80rem]:grid-cols-4">
      {pipeline.data.columns.map((column) => (
        <section
          key={column.status}
          aria-labelledby={`column-${column.status}`}
          className="flex flex-col gap-3 rounded-2xl bg-sunken p-3"
        >
          <h2
            id={`column-${column.status}`}
            className="flex items-center justify-between px-1 pt-1 text-sm font-semibold text-fg"
          >
            {isColumnStatus(column.status) ? t(`columns.${column.status}`) : column.status}
            <span className="min-w-7 rounded-full bg-surface px-2 py-0.5 text-center text-xs text-fg-muted tabular-nums">
              {column.total}
            </span>
          </h2>
          {column.items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line-field px-3 py-6 text-center text-sm text-fg-muted">
              {t("empty")}
            </p>
          ) : (
            column.items.map((item) => (
              <PipelineCard
                key={item.id}
                item={item}
                sectorName={sectorName(item.sector_id)}
                now={now}
              />
            ))
          )}
        </section>
      ))}
    </div>
  );
}
