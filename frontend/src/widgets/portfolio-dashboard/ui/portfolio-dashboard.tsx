"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  LagText,
  ProjectStatus,
  useProjects,
  useSummary,
  type Breakdown,
  type PortfolioProject,
} from "@/entities/portfolio-project";
import { localizedName, useRegions, useSectors } from "@/entities/reference";
import { Link, useRouter } from "@/shared/i18n";
import { cn, numberFormat } from "@/shared/lib";
import {
  EmptyState,
  ErrorState,
  FigureTiles,
  LoadingState,
  Mark,
  Meter,
  Panel,
  riseStyle,
  StateGlyph,
  surfaceClass,
} from "@/shared/ui";
import { ReturnsTable } from "./returns-table";

interface PortfolioDashboardProps {
  cardHref?: string;
  map?: ReactNode;
}

const heading = "text-lg font-semibold text-fg";
const columns = ["project", "sector", "invested", "status", "plan"] as const;
const cell =
  "block @min-[64rem]:table-cell @min-[64rem]:border-t @min-[64rem]:border-line @min-[64rem]:px-4 @min-[64rem]:py-4 @min-[64rem]:align-top @min-[64rem]:group-first:border-t-0";

function Distribution({
  id,
  title,
  items,
  name,
  money,
}: {
  id: string;
  title: string;
  items: Breakdown[];
  name: (id: string) => string;
  money: (value: number) => string;
}) {
  const t = useTranslations("widgets.portfolio-dashboard");
  const top = Math.max(...items.map((item) => item.invested_amount), 1);
  return (
    <Panel id={id} title={title}>
      <ul className="flex flex-col gap-4">
        {items.map((item, index) => (
          <li key={item.id} className="flex flex-col gap-2 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="min-w-0 text-fg">{name(item.id)}</span>
              <span className="text-right whitespace-nowrap text-fg-muted tabular-nums">
                {t("projectsShort", { count: item.projects })} · {money(item.invested_amount)}
              </span>
            </div>
            <Meter value={item.invested_amount / top} order={index} className="h-1.5" />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function PortfolioDashboard({ cardHref, map }: PortfolioDashboardProps) {
  const t = useTranslations("widgets.portfolio-dashboard");
  const locale = useLocale();
  const router = useRouter();
  const summary = useSummary();
  const projects = useProjects();
  const sectors = useSectors();
  const regions = useRegions();
  const numbers = numberFormat(locale, { maximumFractionDigits: 1 });
  const currency = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const money = (value: number) => currency.format(value);
  const sectorName = (id: string) => {
    const sector = (sectors.data ?? []).find((item) => item.id === id);
    return sector ? localizedName(sector, locale) : "—";
  };
  const regionName = (id: string) => {
    const region = (regions.data ?? []).find((item) => item.id === id);
    return region ? localizedName(region, locale) : "—";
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
  const troubles = (project: PortfolioProject) =>
    project.overdue_obligations + project.breached_obligations;
  const lagging = projects.data.items.filter(
    (project) =>
      project.signals.length > 0 ||
      (project.status === "active" && troubles(project) + project.overdue_reports > 0),
  );
  const figures = [
    ["invested", money(data.invested_amount)],
    ["released", money(data.released_amount)],
    ["active", t("activeValue", { active: data.active, total: data.projects_total })],
    ["jobs", t("jobsValue", { planned: data.planned_jobs, fact: data.fact_jobs })],
  ] as const;
  const titleOf = (project: PortfolioProject) =>
    cardHref ? (
      <Link
        href={`${cardHref}/${project.id}`}
        className="rounded-sm font-semibold text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
      >
        {project.title}
      </Link>
    ) : (
      <span className="font-semibold text-fg">{project.title}</span>
    );

  return (
    <div className="flex flex-col gap-8">
      {lagging.length > 0 ? (
        <section aria-labelledby="portfolio-lagging" className="flex flex-col gap-3">
          <h2 id="portfolio-lagging" className={heading}>
            {t("lagging")}
          </h2>
          <ul className="grid gap-4 @min-[64rem]:grid-cols-2">
            {lagging.map((project, index) => (
              <li key={project.id} className="rise flex" style={riseStyle(index)}>
                <article className={cn(surfaceClass, "flex w-full flex-col gap-3 p-5")}>
                  <div className="flex flex-col text-lg leading-7">
                    {titleOf(project)}
                    <span className="text-sm text-fg-muted">
                      {project.organization_name ?? "—"}
                    </span>
                  </div>
                  <ul className="flex flex-col gap-1.5 text-sm text-fg">
                    {project.signals.map((signal) => (
                      <li key={`${signal.metric}-${signal.period}`} className="flex gap-2">
                        <StateGlyph tone="warning" state="attention" className="mt-[3px]" />
                        <span className="first-letter:uppercase">
                          <LagText signal={signal} />
                        </span>
                      </li>
                    ))}
                    {project.overdue_reports > 0 ? (
                      <li className="flex gap-2">
                        <StateGlyph tone="bad" state="attention" className="mt-[3px]" />
                        {t("reports", { count: project.overdue_reports })}
                      </li>
                    ) : null}
                    {troubles(project) > 0 ? (
                      <li className="flex gap-2">
                        <StateGlyph tone="bad" state="attention" className="mt-[3px]" />
                        {t("obligations", { count: troubles(project) })}
                      </li>
                    ) : null}
                  </ul>
                  <div className="mt-auto flex flex-col gap-2 pt-2">
                    <p className="text-sm text-fg-muted">
                      {t("releasedShort", { amount: money(project.released_amount) })}
                    </p>
                    <Meter
                      value={project.released_amount / Math.max(project.invested_amount, 1)}
                      order={index}
                    />
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className={cn(surfaceClass, "flex items-center gap-3 px-5 py-4 font-medium text-fg")}>
          <StateGlyph tone="good" state="done" className="size-4" />
          {t("onPlan")}
        </p>
      )}
      <FigureTiles
        label={t("figures")}
        items={figures.map(([key, value]) => ({
          key,
          label: t(key),
          value,
          extra:
            key === "released" ? (
              <Meter value={data.released_amount / Math.max(data.invested_amount, 1)} />
            ) : undefined,
        }))}
      />
      <section aria-labelledby="portfolio-projects" className="flex flex-col gap-3">
        <h2 id="portfolio-projects" className={heading}>
          {t("list")}
        </h2>
        <table className="block w-full border-separate border-spacing-0 text-left text-sm @min-[64rem]:table @min-[64rem]:rounded-xl @min-[64rem]:border @min-[64rem]:border-line @min-[64rem]:bg-surface @min-[64rem]:shadow-xs">
          <caption className="sr-only">{t("list")}</caption>
          <thead className="hidden text-sm text-fg-muted @min-[64rem]:table-header-group">
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  scope="col"
                  className="border-b border-line px-4 py-3 font-medium first:pl-5"
                >
                  {t(`columns.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="flex flex-col gap-3 @min-[64rem]:table-row-group">
            {projects.data.items.map((project) => (
              <tr
                key={project.id}
                data-signals={project.signals.length > 0 || undefined}
                className={cn(
                  "group grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 rounded-xl border border-line bg-surface p-4 shadow-xs transition-colors duration-(--duration-fast) @min-[64rem]:table-row @min-[64rem]:border-0 @min-[64rem]:bg-transparent @min-[64rem]:p-0 @min-[64rem]:shadow-none",
                  cardHref && "cursor-pointer hover:bg-page @min-[64rem]:hover:bg-page",
                )}
                onClick={(event) => {
                  if (
                    cardHref &&
                    event.target instanceof Element &&
                    !event.target.closest("a, button")
                  ) {
                    router.push(`${cardHref}/${project.id}`);
                  }
                }}
              >
                <th scope="row" className={cn(cell, "min-w-0 font-normal @min-[64rem]:pl-5")}>
                  <span>
                    <span className="min-w-0">
                      {titleOf(project)}
                      <span className="block text-xs text-fg-muted">
                        {project.organization_name ?? "—"}
                      </span>
                    </span>
                  </span>
                </th>
                <td className={cn(cell, "order-3 text-fg-muted @min-[64rem]:text-fg")}>
                  {sectorName(project.sector_id)}
                </td>
                <td className={cn(cell, "order-2 text-right tabular-nums @min-[64rem]:text-left")}>
                  <span className="font-semibold text-fg">{money(project.invested_amount)}</span>
                  <span className="block text-xs text-fg-muted">
                    {t("share", { value: numbers.format(project.fund_share_percent) })}
                  </span>
                  <span className="block text-xs text-fg-muted">
                    {t("releasedShort", { amount: money(project.released_amount) })}
                  </span>
                </td>
                <td className={cn(cell, "order-4 text-right @min-[64rem]:text-left")}>
                  <ProjectStatus status={project.status} />
                </td>
                <td className={cn(cell, "order-5 col-span-2")}>
                  {project.signals.length > 0 ? (
                    <Mark tone="warning">{t("behind", { count: project.signals.length })}</Mark>
                  ) : (
                    <span className="text-fg-muted">{t("notBehind")}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <ReturnsTable cardHref={cardHref} />
      <div className="grid gap-4 @min-[64rem]:grid-cols-2">
        <Distribution
          id="portfolio-sectors"
          title={t("bySector")}
          items={data.by_sector}
          name={sectorName}
          money={money}
        />
        <Distribution
          id="portfolio-regions"
          title={t("byRegion")}
          items={data.by_region}
          name={regionName}
          money={money}
        />
      </div>
      {map ? <div className={cn(surfaceClass, "p-5 @min-[40rem]:p-6")}>{map}</div> : null}
    </div>
  );
}
