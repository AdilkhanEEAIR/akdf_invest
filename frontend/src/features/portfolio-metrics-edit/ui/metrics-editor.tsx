"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  metricKinds,
  portfolioKeys,
  saveMetrics,
  type MetricInput,
  type MetricKind,
  type ProjectDetail,
} from "@/entities/portfolio-project";
import { Button, FormError, Input, useErrorMessage, useToast } from "@/shared/ui";

interface Cell {
  plan: string;
  fact: string;
}
type Grid = Record<string, Record<MetricKind, Cell>>;

const PERIOD = /^\d{4}-Q[1-4]$/;
const EMPTY_CELL: Cell = { plan: "", fact: "" };

function gridOf(project: ProjectDetail): Grid {
  const grid: Grid = {};
  for (const row of project.metrics) {
    const cells = grid[row.period] ?? {
      revenue: EMPTY_CELL,
      net_profit: EMPTY_CELL,
      jobs: EMPTY_CELL,
    };
    cells[row.metric] = {
      plan: row.plan_value === null ? "" : String(row.plan_value),
      fact: row.fact_value === null ? "" : String(row.fact_value),
    };
    grid[row.period] = cells;
  }
  return grid;
}

function value(text: string): number | null {
  return text.trim() === "" ? null : Number(text);
}

export function MetricsEditor({ project }: { project: ProjectDetail }) {
  const t = useTranslations("features.portfolio-metrics-edit");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [grid, setGrid] = useState<Grid>(() => gridOf(project));
  const [period, setPeriod] = useState("");
  const readOnly = project.status === "exited";
  const save = useMutation({
    mutationFn: () => {
      const items: MetricInput[] = Object.entries(grid).flatMap(([name, cells]) =>
        metricKinds
          .filter((metric) => cells[metric].plan !== "" || cells[metric].fact !== "")
          .map((metric) => ({
            period: name,
            metric,
            plan_value: value(cells[metric].plan),
            fact_value: value(cells[metric].fact),
          })),
      );
      return saveMetrics(project.id, items);
    },
    onSuccess: (saved) => {
      toast.show({ title: tToast("saved"), tone: "success" });
      queryClient.setQueryData(portfolioKeys.project(project.id), saved);
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
    },
  });
  const periods = Object.keys(grid).sort();

  const update = (name: string, metric: MetricKind, field: keyof Cell, text: string) => {
    const row = grid[name];
    if (!row) {
      return;
    }
    setGrid({ ...grid, [name]: { ...row, [metric]: { ...row[metric], [field]: text } } });
  };

  return (
    <section aria-labelledby="metrics-title" className="flex flex-col gap-4">
      <h2 id="metrics-title" className="text-2xl font-semibold tracking-tight text-fg">
        {t("title")}
      </h2>
      <div className="relative overflow-x-auto rounded-xl border-2 border-line-card bg-surface shadow-xs">
        <table className="w-full min-w-[48rem] text-left text-sm">
          <caption className="sr-only">{t("title")}</caption>
          <thead className="bg-sunken text-xs tracking-wide text-fg-muted uppercase">
            <tr>
              <th scope="col" className="px-3 py-3 font-semibold">
                {t("period")}
              </th>
              {metricKinds.map((metric) => (
                <th key={metric} scope="col" className="px-3 py-3 font-semibold">
                  {t(`metrics.${metric}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {periods.map((name) => (
              <tr key={name} className="border-t border-line align-top">
                <th scope="row" className="px-3 py-3 font-semibold">
                  {name}
                </th>
                {metricKinds.map((metric) => (
                  <td key={metric} className="px-3 py-2">
                    <div className="grid grid-cols-2 gap-1">
                      {(["plan", "fact"] as const).map((field) => (
                        <Input
                          key={field}
                          type="number"
                          min={0}
                          disabled={readOnly}
                          aria-label={t(`cell.${field}`, {
                            metric: t(`metrics.${metric}`),
                            period: name,
                          })}
                          placeholder={t(field)}
                          value={grid[name]?.[metric][field] ?? ""}
                          onChange={(event) => {
                            update(name, metric, field, event.target.value);
                          }}
                        />
                      ))}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {readOnly ? (
        <p className="text-fg-muted text-sm">{t("readOnly")}</p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <Input
            aria-label={t("newPeriod")}
            placeholder="2027-Q1"
            className="w-36"
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value.trim().toUpperCase());
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={!PERIOD.test(period) || period in grid}
            onClick={() => {
              setGrid({
                ...grid,
                [period]: { revenue: EMPTY_CELL, net_profit: EMPTY_CELL, jobs: EMPTY_CELL },
              });
              setPeriod("");
            }}
          >
            {t("addPeriod")}
          </Button>
          <Button
            type="button"
            disabled={save.isPending || periods.length === 0}
            onClick={() => {
              save.mutate();
            }}
          >
            {t("save")}
          </Button>
        </div>
      )}
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
    </section>
  );
}
