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
import { Link } from "@/shared/i18n";
import { cn, numberFormat } from "@/shared/lib";
import {
  darkSlabClass,
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  Mark,
  Meter,
  Panel,
  riseStyle,
  StateGlyph,
  surfaceClass,
  tileClass,
} from "@/shared/ui";
import { ReturnsTable } from "./returns-table";

interface PortfolioDashboardProps {
  cardHref?: string;
  map?: ReactNode;
}

const heading = "font-serif text-xl font-semibold text-fg";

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
              <span className="text-right whitespace-nowrap text-fg-muted">
                {t("projectsShort", { count: item.projects })} · {money(item.invested_amount)}
              </span>
            </div>
            <Meter value={item.invested_amount / top} order={index} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function PortfolioDashboard({ cardHref, map }: PortfolioDashboardProps) {
  const t = useTranslations("widgets.portfolio-dashboard");
  const locale = useLocale();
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
  const released = data.released_amount / Math.max(data.invested_amount, 1);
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

  const figure = (key: string, label: string, value: string, extra?: ReactNode) => (
    <div key={key} className="flex min-w-0 flex-col gap-1">
      <dt className="text-sm text-fg-on-inverse-muted first-letter:uppercase">{label}</dt>
      <dd className="font-serif text-xl leading-8 font-semibold">{value}</dd>
      {extra}
    </div>
  );
  const summaryBlock = (
    <section
      aria-label={t("figures")}
      className={cn(darkSlabClass, "flex flex-col p-5 @min-[40rem]:p-7")}
    >
      <dl
        className={cn(
          "grid flex-1 content-between gap-6",
          lagging.length > 0
            ? "@min-[36rem]:grid-cols-2 @min-[72rem]:grid-cols-1"
            : "@min-[36rem]:grid-cols-2 @min-[72rem]:grid-cols-4",
        )}
      >
        <div className="flex min-w-0 flex-col gap-1">
          <dt className="text-sm text-fg-on-inverse-muted first-letter:uppercase">
            {t("invested")}
          </dt>
          <dd className="font-serif text-[min(2rem,10vw)] leading-10 font-semibold">
            {money(data.invested_amount)}
          </dd>
        </div>
        {figure(
          "released",
          t("released"),
          money(data.released_amount),
          <Meter value={released} tone="warning" className="mt-1" />,
        )}
        {figure(
          "active",
          t("active"),
          t("activeValue", { active: data.active, total: data.projects_total }),
        )}
        {figure(
          "jobs",
          t("jobs"),
          t("jobsValue", { planned: data.planned_jobs, fact: data.fact_jobs }),
        )}
      </dl>
    </section>
  );

  return (
    <div className="flex flex-col gap-8">
      {lagging.length > 0 ? (
        <div className="grid gap-5 @min-[72rem]:grid-cols-[20rem_minmax(0,1fr)]">
          {summaryBlock}
          <Panel id="portfolio-lagging" title={t("lagging")} count={lagging.length}>
            <ul data-row="2" className="card-grid grid flex-1 gap-4">
              {lagging.map((project, index) => (
                <li key={project.id} className="rise flex" style={riseStyle(index)}>
                  <article className={cn(tileClass, "flex w-full flex-col gap-4 p-5")}>
                    <div className="flex flex-col text-lg leading-7">
                      {titleOf(project)}
                      <span className="text-sm text-fg-muted">
                        {project.organization_name ?? "—"}
                      </span>
                    </div>
                    <ul className="flex flex-col gap-2 text-fg">
                      {project.signals.map((signal) => (
                        <li key={`${signal.metric}-${signal.period}`} className="flex gap-2.5">
                          <StateGlyph tone="warning" state="attention" className="mt-0.5" />
                          <span className="first-letter:uppercase">
                            <LagText signal={signal} />
                          </span>
                        </li>
                      ))}
                      {project.overdue_reports > 0 ? (
                        <li className="flex gap-2.5">
                          <StateGlyph tone="bad" state="attention" className="mt-0.5" />
                          {t("reports", { count: project.overdue_reports })}
                        </li>
                      ) : null}
                      {troubles(project) > 0 ? (
                        <li className="flex gap-2.5">
                          <StateGlyph tone="bad" state="attention" className="mt-0.5" />
                          {t("obligations", { count: troubles(project) })}
                        </li>
                      ) : null}
                    </ul>
                    <div className="mt-auto flex flex-col gap-2">
                      <p className="text-sm text-fg-muted first-letter:uppercase">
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
          </Panel>
        </div>
      ) : (
        <>
          {summaryBlock}
          <p className={cn(surfaceClass, "flex items-center gap-3 px-5 py-4 font-medium text-fg")}>
            <StateGlyph tone="good" state="done" />
            {t("onPlan")}
          </p>
        </>
      )}
      <section aria-labelledby="portfolio-projects" className="flex flex-col gap-4">
        <h2 id="portfolio-projects" className={heading}>
          {t("list")}
        </h2>
        <DataTable
          caption={t("list")}
          columns={[
            { key: "project", label: t("columns.project") },
            { key: "sector", label: t("columns.sector") },
            { key: "invested", label: t("columns.invested") },
            { key: "released", label: t("columns.released"), className: "w-44" },
            { key: "status", label: t("columns.status") },
            { key: "plan", label: t("columns.plan") },
          ]}
          rows={projects.data.items.map((project, index) => ({
            key: project.id,
            href: cardHref ? `${cardHref}/${project.id}` : undefined,
            flagged: project.signals.length > 0,
            cells: [
              <span key="project" className="flex min-w-0 flex-col text-base">
                {titleOf(project)}
                <span className="text-sm text-fg-muted">{project.organization_name ?? "—"}</span>
              </span>,
              sectorName(project.sector_id),
              <span key="invested" className="flex flex-col">
                <span className="font-serif text-lg leading-6 font-semibold text-fg">
                  {money(project.invested_amount)}
                </span>
                <span className="text-fg-muted">
                  {t("share", { value: numbers.format(project.fund_share_percent) })}
                </span>
              </span>,
              <span key="released" className="flex w-36 flex-col gap-1.5">
                <span className="text-fg">{money(project.released_amount)}</span>
                <Meter
                  value={project.released_amount / Math.max(project.invested_amount, 1)}
                  order={index}
                />
              </span>,
              <ProjectStatus key="status" status={project.status} />,
              project.signals.length > 0 ? (
                <Mark key="plan" tone="warning">
                  {t("behind", { count: project.signals.length })}
                </Mark>
              ) : (
                <span key="plan" className="text-fg-muted">
                  {t("notBehind")}
                </span>
              ),
            ],
          }))}
        />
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
