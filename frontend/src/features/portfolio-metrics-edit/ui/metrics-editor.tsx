"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  deviationPercent,
  metricKinds,
  nextQuarter,
  portfolioKeys,
  quarterOf,
  quartersBetween,
  saveMetrics,
  useQuarterName,
  type MetricInput,
  type MetricKind,
  type ProjectDetail,
} from "@/entities/portfolio-project";
import { cn, numberFormat } from "@/shared/lib";
import {
  Button,
  EmptyState,
  FormError,
  Input,
  NativeSelect,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

interface Cell {
  plan: string;
  fact: string;
}
type Row = Record<MetricKind, Cell>;
type Grid = Record<string, Row>;

const EMPTY_CELL: Cell = { plan: "", fact: "" };
const EMPTY_ROW: Row = { revenue: EMPTY_CELL, net_profit: EMPTY_CELL, jobs: EMPTY_CELL };
const columns = ["period", "metric", "plan", "fact", "deviation"] as const;
const cell = "block @min-[48rem]:table-cell @min-[48rem]:px-3 @min-[48rem]:py-2.5";

function gridOf(project: ProjectDetail): Grid {
  const grid: Grid = {};
  for (const row of project.metrics) {
    grid[row.period] = {
      ...(grid[row.period] ?? EMPTY_ROW),
      [row.metric]: {
        plan: row.plan_value === null ? "" : String(row.plan_value),
        fact: row.fact_value === null ? "" : String(row.fact_value),
      },
    };
  }
  return grid;
}

function value(text: string): number | null {
  return text.trim() === "" ? null : Number(text);
}

function changesOf(before: Grid, after: Grid): MetricInput[] {
  return Object.keys(after)
    .sort()
    .flatMap((period) =>
      metricKinds.flatMap((metric) => {
        const now = after[period]?.[metric] ?? EMPTY_CELL;
        const was = before[period]?.[metric] ?? EMPTY_CELL;
        return now.plan === was.plan && now.fact === was.fact
          ? []
          : [{ period, metric, plan_value: value(now.plan), fact_value: value(now.fact) }];
      }),
    );
}

interface MetricsEditorProps {
  project: ProjectDetail;
  canEdit: boolean;
}

export function MetricsEditor({ project, canEdit }: MetricsEditorProps) {
  const t = useTranslations("features.portfolio-metrics-edit");
  const tProject = useTranslations("entities.portfolio-project");
  const tToast = useTranslations("shared.toast");
  const locale = useLocale();
  const toast = useToast();
  const quarter = useQuarterName();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Grid | null>(null);
  const [chosen, setChosen] = useState("");
  const saved = gridOf(project);
  const grid = draft ?? saved;
  const changes = draft ? changesOf(saved, draft) : [];
  const save = useMutation({
    mutationFn: () => saveMetrics(project.id, changes),
    onSuccess: (result) => {
      toast.show({ title: tToast("saved"), tone: "success" });
      queryClient.setQueryData(portfolioKeys.project(project.id), result);
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
      setDraft(null);
    },
  });
  const numbers = numberFormat(locale, { maximumFractionDigits: 0 });
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const percent = numberFormat(locale, { maximumFractionDigits: 1, signDisplay: "exceptZero" });
  const shown = (metric: MetricKind, text: string) => {
    const amount = value(text);
    if (amount === null) {
      return "—";
    }
    return metric === "jobs" ? numbers.format(amount) : money.format(amount);
  };

  const periods = Object.keys(grid).sort().reverse();
  const invested = quarterOf(project.investment_date);
  const earliest = [invested, ...periods].sort()[0] ?? invested;
  const free = quartersBetween(earliest, quarterOf(project.planned_exit_date)).filter(
    (period) => !(period in grid),
  );
  const latest = periods[0];
  const suggested =
    free.find((period) => period === (latest ? nextQuarter(latest) : invested)) ?? free[0] ?? "";
  const next = free.includes(chosen) ? chosen : suggested;

  const start = () => {
    save.reset();
    setChosen("");
    setDraft(periods.length === 0 && suggested ? { [suggested]: EMPTY_ROW } : saved);
  };
  const update = (period: string, metric: MetricKind, field: keyof Cell, text: string) => {
    const row = grid[period] ?? EMPTY_ROW;
    setDraft({ ...grid, [period]: { ...row, [metric]: { ...row[metric], [field]: text } } });
  };

  return (
    <section aria-labelledby="metrics-title" className="flex flex-col gap-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <h2 id="metrics-title" className="text-lg font-semibold text-fg">
          {t("title")}
        </h2>
        {canEdit && draft === null && periods.length > 0 ? (
          <Button type="button" variant="outline" onClick={start}>
            <Pencil aria-hidden="true" />
            {t("edit")}
          </Button>
        ) : null}
      </div>
      {periods.length === 0 ? (
        <EmptyState
          illustration={null}
          title={t("empty")}
          action={
            canEdit ? (
              <Button type="button" variant="outline" onClick={start}>
                {t("edit")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <table className="block w-full text-left text-sm @min-[48rem]:table">
          <caption className="sr-only">{t("title")}</caption>
          <thead className="hidden border-b border-line text-xs text-fg-muted @min-[48rem]:table-header-group">
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  scope="col"
                  className={cn(
                    "px-3 py-2.5 font-medium first:pl-0",
                    column !== "period" && column !== "metric" && "text-right",
                  )}
                >
                  {t(`columns.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          {periods.map((period) => (
            <tbody
              key={period}
              className="block border-t border-line py-3 @min-[48rem]:table-row-group @min-[48rem]:py-0"
            >
              {metricKinds.map((metric, index) => {
                const { plan, fact } = grid[period]?.[metric] ?? EMPTY_CELL;
                const deviation = deviationPercent(value(plan), value(fact));
                const behind = deviation !== null && deviation < -project.signal_threshold_percent;
                return (
                  <tr
                    key={metric}
                    data-behind={behind || undefined}
                    className="grid grid-cols-2 items-center gap-x-3 gap-y-1 py-1.5 @min-[48rem]:table-row @min-[48rem]:py-0"
                  >
                    {index === 0 ? (
                      <th
                        scope="rowgroup"
                        rowSpan={metricKinds.length}
                        className={cn(
                          cell,
                          "col-span-2 font-semibold text-fg @min-[48rem]:pl-0 @min-[48rem]:align-top",
                        )}
                      >
                        {quarter(period)}
                      </th>
                    ) : null}
                    <th scope="row" className={cn(cell, "font-normal text-fg")}>
                      {tProject(`metrics.${metric}`)}
                    </th>
                    {(["plan", "fact"] as const).map((field) => (
                      <td
                        key={field}
                        className={cn(
                          cell,
                          "order-3 text-fg tabular-nums @min-[48rem]:text-right",
                          field === "fact" && "text-right",
                        )}
                      >
                        {draft === null ? (
                          <>
                            <span className="text-fg-muted @min-[48rem]:hidden">
                              {t(`columns.${field}`)}{" "}
                            </span>
                            {shown(metric, grid[period]?.[metric][field] ?? "")}
                          </>
                        ) : (
                          <>
                            <span
                              aria-hidden="true"
                              className="block text-left text-xs text-fg-muted @min-[48rem]:hidden"
                            >
                              {t(`columns.${field}`)}
                            </span>
                            <Input
                              type="number"
                              min={metric === "net_profit" ? undefined : 0}
                              step={1}
                              aria-label={t(`cell.${field}`, {
                                metric: tProject(`metrics.${metric}`),
                                period: quarter(period),
                              })}
                              className="h-10 text-right tabular-nums @min-[48rem]:ml-auto @min-[48rem]:max-w-40"
                              value={grid[period]?.[metric][field] ?? ""}
                              onChange={(event) => {
                                update(period, metric, field, event.target.value);
                              }}
                            />
                          </>
                        )}
                      </td>
                    ))}
                    <td
                      className={cn(
                        cell,
                        "order-2 text-right tabular-nums @min-[48rem]:order-none",
                        behind ? "font-semibold text-fg-warning" : "text-fg-muted",
                      )}
                    >
                      {deviation === null ? (
                        "—"
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          {behind ? (
                            <>
                              <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
                              <span className="sr-only">{t("behind")}</span>
                            </>
                          ) : null}
                          {percent.format(deviation)}%
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      )}
      {draft === null ? null : (
        <div className="flex flex-col gap-4 border-t border-line pt-4">
          {next === "" ? null : (
            <div className="flex flex-wrap items-center gap-3">
              <NativeSelect
                aria-label={t("newPeriod")}
                className="w-44"
                value={next}
                onChange={(event) => {
                  setChosen(event.target.value);
                }}
              >
                {free.map((period) => (
                  <option key={period} value={period}>
                    {quarter(period)}
                  </option>
                ))}
              </NativeSelect>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setDraft({ ...grid, [next]: EMPTY_ROW });
                  setChosen("");
                }}
              >
                <Plus aria-hidden="true" />
                {t("addPeriod")}
              </Button>
            </div>
          )}
          <FormError message={save.error ? errorMessage(save.error) : undefined} />
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              loading={save.isPending}
              disabled={changes.length === 0}
              onClick={() => {
                save.mutate();
              }}
            >
              {t("save")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={save.isPending}
              onClick={() => {
                setDraft(null);
              }}
            >
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
