"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useProjects, useSummary, type Breakdown } from "@/entities/portfolio-project";
import { localizedName, useRegions, useSectors } from "@/entities/reference";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";

interface PortfolioDashboardProps {
  projectHref?: (id: string) => string;
  link?: (href: string, label: string) => ReactNode;
  map?: ReactNode;
}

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
    <section className="flex flex-col gap-2 rounded-lg border p-4">
      <h3 className="font-semibold">{title}</h3>
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-1 text-sm">
            <div className="flex justify-between gap-2">
              <span>{name(item.id)}</span>
              <span className="text-muted-foreground">
                {t("projectsShort", { count: item.projects })} · {money(item.invested_amount)}
              </span>
            </div>
            <div className="bg-muted h-2 rounded">
              <div
                className="bg-primary h-2 rounded"
                style={{ width: `${String(Math.round((item.invested_amount / top) * 100))}%` }}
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
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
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
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {counters.map(([label, value]) => (
          <div key={label} className="rounded-lg border p-4">
            <dt className="text-muted-foreground text-sm">{label}</dt>
            <dd className="text-xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {map}
      <div className="grid gap-4 lg:grid-cols-2">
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
      <section aria-labelledby="portfolio-projects" className="flex flex-col gap-2">
        <h3 id="portfolio-projects" className="font-semibold">
          {t("list")}
        </h3>
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <caption className="sr-only">{t("list")}</caption>
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th scope="col" className="p-2 font-medium">
                  {t("columns.project")}
                </th>
                <th scope="col" className="p-2 font-medium">
                  {t("columns.sector")}
                </th>
                <th scope="col" className="p-2 font-medium">
                  {t("columns.invested")}
                </th>
                <th scope="col" className="p-2 font-medium">
                  {t("columns.status")}
                </th>
                <th scope="col" className="p-2 font-medium">
                  {t("columns.signals")}
                </th>
              </tr>
            </thead>
            <tbody>
              {projects.data.items.map((project) => (
                <tr
                  key={project.id}
                  className={project.signals.length > 0 ? "border-t bg-amber-50" : "border-t"}
                >
                  <th scope="row" className="p-2 font-medium">
                    {projectHref && link
                      ? link(projectHref(project.id), project.title)
                      : project.title}
                    <span className="text-muted-foreground block text-xs">
                      {project.organization_name ?? ""}
                    </span>
                  </th>
                  <td className="p-2">{sectorName(project.sector_id)}</td>
                  <td className="p-2">
                    {money(project.invested_amount)}
                    <span className="text-muted-foreground block text-xs">
                      {numbers.format(project.fund_share_percent)}%
                    </span>
                  </td>
                  <td className="p-2">{t(`statuses.${project.status}`)}</td>
                  <td className="p-2">
                    {project.signals.length > 0
                      ? project.signals.map((signal) => (
                          <span
                            key={`${signal.metric}-${signal.period}`}
                            className="block text-amber-900"
                          >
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
