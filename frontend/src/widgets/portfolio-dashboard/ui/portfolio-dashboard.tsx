"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import { motion } from "motion/react";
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
import { cn, duration, ease, numberFormat } from "@/shared/lib";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";
import { ReturnsTable } from "./returns-table";

interface PortfolioDashboardProps {
  cardHref?: string;
  map?: ReactNode;
}

let barsGrown = false;

const heading = "text-lg font-semibold text-fg";
const columns = ["project", "sector", "invested", "status", "plan"] as const;
const cell = "block @min-[64rem]:table-cell @min-[64rem]:px-3 @min-[64rem]:py-3.5";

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
    <section className="flex min-w-0 flex-col gap-4 border-t border-line pt-5">
      <h2 className={heading}>{title}</h2>
      <ul className="flex flex-col gap-4">
        {items.map((item) => (
          <li key={item.id} className="flex flex-col gap-1.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="min-w-0 text-fg">{name(item.id)}</span>
              <span className="text-right whitespace-nowrap text-fg-muted tabular-nums">
                {t("projectsShort", { count: item.projects })} · {money(item.invested_amount)}
              </span>
            </div>
            <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-sunken">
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
          <ul className="flex flex-col border-b border-line">
            {lagging.map((project) => (
              <li key={project.id} className="flex items-start gap-3 border-t border-line py-3">
                <TriangleAlert
                  aria-hidden="true"
                  className="mt-0.5 size-5 shrink-0 text-fg-warning"
                />
                <div className="flex min-w-0 flex-col gap-1">
                  {titleOf(project)}
                  <ul className="flex flex-col gap-0.5 text-sm text-fg">
                    {project.signals.map((signal) => (
                      <li
                        key={`${signal.metric}-${signal.period}`}
                        className="first-letter:uppercase"
                      >
                        <LagText signal={signal} />
                      </li>
                    ))}
                    {project.overdue_reports > 0 ? (
                      <li>{t("reports", { count: project.overdue_reports })}</li>
                    ) : null}
                    {troubles(project) > 0 ? (
                      <li>{t("obligations", { count: troubles(project) })}</li>
                    ) : null}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="flex items-center gap-2 text-fg">
          <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-fg-success" />
          {t("onPlan")}
        </p>
      )}
      <dl
        aria-label={t("figures")}
        className="grid gap-x-4 gap-y-3 @min-[48rem]:flex @min-[48rem]:gap-0"
      >
        {figures.map(([key, value]) => (
          <div
            key={key}
            className="flex min-w-0 flex-col-reverse justify-end @min-[48rem]:border-l @min-[48rem]:border-line @min-[48rem]:px-5 @min-[48rem]:first:border-l-0 @min-[48rem]:first:pl-0"
          >
            <dt className="text-sm text-fg-muted">{t(key)}</dt>
            <dd className="text-xl font-semibold text-fg tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <section aria-labelledby="portfolio-projects" className="flex flex-col gap-2">
        <h2 id="portfolio-projects" className={heading}>
          {t("list")}
        </h2>
        <table className="block w-full text-left text-sm @min-[64rem]:table">
          <caption className="sr-only">{t("list")}</caption>
          <thead className="hidden border-b border-line text-xs text-fg-muted @min-[64rem]:table-header-group">
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col" className="px-3 py-2.5 font-medium first:pl-0">
                  {t(`columns.${column}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="block border-t border-line @min-[64rem]:table-row-group">
            {projects.data.items.map((project) => (
              <tr
                key={project.id}
                data-signals={project.signals.length > 0 || undefined}
                className={cn(
                  "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-b border-line py-3 @min-[64rem]:table-row @min-[64rem]:py-0",
                  cardHref && "cursor-pointer hover:bg-surface",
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
                <th scope="row" className={cn(cell, "min-w-0 font-normal @min-[64rem]:pl-0")}>
                  {titleOf(project)}
                  <span className="block text-xs text-fg-muted">
                    {project.organization_name ?? "—"}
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
                    <span className="inline-flex items-center gap-1.5 text-fg-warning">
                      <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
                      {t("behind", { count: project.signals.length })}
                    </span>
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
      <div className="grid gap-x-8 gap-y-6 @min-[64rem]:grid-cols-2">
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
      {map ? <div className="border-t border-line pt-5">{map}</div> : null}
    </div>
  );
}
