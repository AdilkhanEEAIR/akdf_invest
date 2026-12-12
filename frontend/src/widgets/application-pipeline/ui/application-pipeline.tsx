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
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {pipeline.data.columns.map((column) => (
        <section
          key={column.status}
          aria-labelledby={`column-${column.status}`}
          className="flex flex-col gap-3 rounded-lg bg-muted/50 p-3"
        >
          <h2
            id={`column-${column.status}`}
            className="flex items-center justify-between text-sm font-semibold"
          >
            {isColumnStatus(column.status) ? t(`columns.${column.status}`) : column.status}
            <span className="rounded-full bg-background px-2 text-xs">{column.total}</span>
          </h2>
          {column.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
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
