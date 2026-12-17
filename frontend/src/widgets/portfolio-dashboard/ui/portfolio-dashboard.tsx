"use client";

import { TriangleAlert } from "lucide-react";
import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useProjects, useSummary, type Breakdown } from "@/entities/portfolio-project";
import { localizedName, useRegions, useSectors } from "@/entities/reference";
import { cn, duration, ease, numberFormat } from "@/shared/lib";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";

interface PortfolioDashboardProps {
  projectHref?: (id: string) => string;
  link?: (href: string, label: string) => ReactNode;
  map?: ReactNode;
}

let barsGrown = false;

function Distribution({
  title,
  items,
  name,
  money,
}: {
  title: string;
  items: Breakdown[];
  name: (id: string) => string;
  money: (value: number) => string;
}) {
  const t = useTranslations("widgets.portfolio-dashboard");
  const top = Math.max(...items.map((item) => item.invested_amount), 1);
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-xl border-2 border-line-card bg-surface p-6 shadow-xs">
      <h3 className="text-lg font-semibold text-fg">{title}</h3>
      <ul className="flex flex-col gap-4">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-1.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="min-w-0 text-fg">{name(item.id)}</span>
              <span className="text-right whitespace-nowrap text-fg-muted tabular-nums">
                {t("projectsShort", { count: item.projects })} · {money(item.invested_amount)}
              </span>
            </div>
            <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-page">
              <motion.div
                className="h-full origin-left rounded-full bg-brand"
                initial={barsGrown ? false : { scaleX: 0 }}
                animate={{ scaleX: item.invested_amount / top }}
                transition={{ duration: duration.slow, ease: ease.out }}
                onAnimationComplete={() => {
                  barsGrown = true;
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PortfolioDashboard({ projectHref, link, map }: PortfolioDashboardProps) {
  const t = useTranslations("widgets.portfolio-dashboard");
  const locale = useLocale();
  const summary = useSummary();
  const projects = useProjects();
  const sectors = useSectors();
  const regions = useRegions();
  const numbers = numberFormat(locale, { maximumFractionDigits: 1 });
  const money = (value: number) => `${numbers.format(value)} USD`;
  const sectorName = (id: string) => {
    const sector = (sectors.data ?? []).find((item) => item.id === id);
    return sector ? localizedName(sector, locale) : id;
  };
  const regionName = (id: string) => {
    const region = (regions.data ?? []).find((item) => item.id === id);
    return region ? localizedName(region, locale) : id;
  };

  if (summary.isPending || projects.isPending) {
    return <LoadingState rows={6} />;
  }
  if (summary.isError || projects.isError) {
    return (
      <ErrorState
        error={summary.error ?? projects.error}
        onRetry={() => {
          void summary.refetch();
          void projects.refetch();
        }}
      />
    );
  }
  const data = summary.data;
  if (data.projects_total === 0) {
    return <EmptyState title={t("empty")} />;
  }
  const counters = [
    [t("invested"), money(data.invested_amount)],
    [
      t("projects"),
      t("projectsValue", { total: data.projects_total, active: data.active, exited: data.exited }),
    ],
    [t("jobs"), t("jobsValue", { planned: data.planned_jobs, fact: data.fact_jobs })],
    [t("signals"), String(data.with_signals.length)],
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid gap-px overflow-hidden rounded-xl border-2 border-line-card bg-line shadow-xs @min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-4">
        {counters.map(([label, value], index) => (
          <div
            key={label}
            className={cn(
              "flex flex-col-reverse gap-1 p-5",
              index === 3 && data.with_signals.length > 0 ? "bg-warning-soft" : "bg-surface",
            )}
          >
            <dt className="text-sm text-fg-muted">{label}</dt>
            <dd className="text-2xl font-semibold text-fg tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {map ? (
        <div className="rounded-xl border-2 border-line-card bg-surface p-6 shadow-xs">{map}</div>
      ) : null}
      <div className="grid gap-4 @min-[64rem]:grid-cols-2">
        <Distribution
          title={t("bySector")}
          items={data.by_sector}
          name={sectorName}
          money={money}
        />
        <Distribution
          title={t("byRegion")}
          items={data.by_region}
          name={regionName}
          money={money}
        />
      </div>
      <section aria-labelledby="portfolio-projects" className="flex flex-col gap-3">
        <h3 id="portfolio-projects" className="text-lg font-semibold text-fg">
          {t("list")}
        </h3>
        <div className="relative overflow-x-auto rounded-xl border-2 border-line-card bg-surface shadow-xs">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <caption className="sr-only">{t("list")}</caption>
            <thead className="bg-sunken text-xs tracking-wide text-fg-muted uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">
                  {t("columns.project")}
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  {t("columns.sector")}
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  {t("columns.invested")}
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  {t("columns.status")}
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  {t("columns.signals")}
                </th>
              </tr>
            </thead>
            <tbody>
              {projects.data.items.map((project) => (
                <tr
                  key={project.id}
                  data-signals={project.signals.length > 0 || undefined}
                  className={cn(
                    "border-t border-line align-top",
                    project.signals.length > 0 && "bg-warning-soft",
                  )}
                >
                  <th scope="row" className="px-4 py-3 font-semibold">
                    {projectHref && link
                      ? link(projectHref(project.id), project.title)
                      : project.title}
                    <span className="text-fg-muted block text-xs">
                      {project.organization_name ?? ""}
                    </span>
                  </th>
                  <td className="px-4 py-3">{sectorName(project.sector_id)}</td>
                  <td className="px-4 py-3">
                    {money(project.invested_amount)}
                    <span className="text-fg-muted block text-xs">
                      {numbers.format(project.fund_share_percent)}%
                    </span>
                  </td>
                  <td className="px-4 py-3">{t(`statuses.${project.status}`)}</td>
                  <td className="px-4 py-3">
                    {project.signals.length > 0
                      ? project.signals.map((signal) => (
                          <span
                            key={`${signal.metric}-${signal.period}`}
                            className="flex items-start gap-1.5 text-fg-warning"
                          >
                            <TriangleAlert
                              aria-hidden="true"
                              className="mt-0.5 size-3.5 shrink-0"
                            />
                            {t("signal", {
                              metric: t(`metrics.${signal.metric}`),
                              period: signal.period,
                              deviation: numbers.format(signal.deviation_percent),
                            })}
                          </span>
                        ))
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
