"use client";

import { ChevronDown, LogOut, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { LagText, ProjectStatus, useProject } from "@/entities/portfolio-project";
import { localizedName, useRegions, useSectors } from "@/entities/reference";
import { ContractsPanel } from "@/features/contract-manage";
import { ObligationsPanel } from "@/features/obligation-manage";
import { ExitDialog, ReturnsPanel } from "@/features/portfolio-exit";
import { ReportsPanel } from "@/features/report-review";
import { TranchesPanel } from "@/features/tranche-manage";
import { VisitsPanel } from "@/features/visit-record";
import { MetricsEditor } from "@/features/portfolio-metrics-edit";
import { Link, usePathname, useRouter } from "@/shared/i18n";
import { dateTimeFormat, numberFormat } from "@/shared/lib";
import {
  Breadcrumbs,
  Button,
  ErrorState,
  LoadingState,
  Menu,
  PageHeader,
  TabPanel,
  Tabs,
} from "@/shared/ui";

const tabs = ["overview", "obligations", "contracts", "tranches", "monitoring", "returns"] as const;
type ProjectTab = (typeof tabs)[number];

interface PortfolioProjectViewProps {
  projectId: string;
  area: "analyst" | "board";
}

export function PortfolioProjectView({ projectId, area }: PortfolioProjectViewProps) {
  const t = useTranslations("pages.portfolio-project");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const wanted = searchParams?.get("tab");
  const tab: ProjectTab = tabs.find((item) => item === wanted) ?? "overview";
  const project = useProject(projectId);
  const sectors = useSectors();
  const regions = useRegions();
  const [exiting, setExiting] = useState(false);
  const numbers = numberFormat(locale, { maximumFractionDigits: 1 });
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const short = dateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });

  if (project.isPending) {
    return <LoadingState rows={6} />;
  }
  if (project.isError) {
    return (
      <ErrorState
        error={project.error}
        onRetry={() => {
          void project.refetch();
        }}
      />
    );
  }
  const data = project.data;
  const troubles = data.overdue_obligations + data.breached_obligations;
  const canManage = area === "analyst" && data.status === "active";
  const day = (value: string) => short.format(new Date(`${value}T00:00:00Z`));
  const sector = (sectors.data ?? []).find((item) => item.id === data.sector_id);
  const region = (regions.data ?? []).find((item) => item.id === data.region_id);
  const about = [
    data.organization_name,
    sector ? localizedName(sector, locale) : null,
    region ? localizedName(region, locale) : null,
  ].filter((item) => item !== null);
  const figures = [
    ["invested", money.format(data.invested_amount)],
    ["released", money.format(data.released_amount)],
    ["share", `${numbers.format(data.fund_share_percent)}%`],
    ["jobs", numbers.format(data.planned_jobs)],
    ["investedAt", day(data.investment_date)],
    ["exitPlanned", day(data.planned_exit_date)],
  ] as const;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-5">
        <PageHeader
          breadcrumbs={
            <Breadcrumbs
              items={[{ label: t("back"), href: `/${area}/portfolio` }]}
              current={data.title}
            />
          }
          title={data.title}
          description={about.join(" · ")}
          meta={
            <>
              <ProjectStatus status={data.status} />
              <Link
                href={`/${area}/applications/${data.application_id}`}
                className="rounded-sm text-fg-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
              >
                {data.application_number
                  ? t("application", { number: data.application_number })
                  : t("applicationUnnumbered")}
              </Link>
            </>
          }
          actions={
            canManage ? (
              <Menu
                trigger={
                  <Button variant="outline">
                    {t("more")}
                    <ChevronDown aria-hidden="true" />
                  </Button>
                }
                items={[
                  {
                    id: "exit",
                    label: t("exit"),
                    icon: <LogOut />,
                    onSelect: () => {
                      setExiting(true);
                    },
                  },
                ]}
              />
            ) : undefined
          }
        />
        {data.status === "exited" ? (
          <p className="max-w-2xl break-words text-fg">
            {t("exited", {
              date: data.exited_at ? day(data.exited_at) : "—",
              note: data.exit_note ?? "—",
            })}
          </p>
        ) : null}
        <dl
          aria-label={t("figures")}
          className="grid grid-cols-2 gap-x-4 gap-y-3 @min-[48rem]:flex @min-[48rem]:gap-0"
        >
          {figures.map(([key, value]) => (
            <div
              key={key}
              className="flex min-w-0 flex-col-reverse justify-end first:col-span-2 @min-[48rem]:border-l @min-[48rem]:border-line @min-[48rem]:px-4 @min-[48rem]:first:border-l-0 @min-[48rem]:first:pl-0"
            >
              <dt className="text-sm text-fg-muted">{t(key)}</dt>
              <dd className="text-xl font-semibold text-fg tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <Tabs
        label={t("tabs.label")}
        tabs={tabs.map((id) => ({ id, label: t(`tabs.${id}`) }))}
        value={tab}
        onChange={(next) => {
          router.replace(next === "overview" ? pathname : `${pathname}?tab=${next}`);
        }}
      />
      <TabPanel id={tab}>
        {tab === "obligations" ? (
          <ObligationsPanel projectId={projectId} canManage={canManage} />
        ) : null}
        {tab === "contracts" ? (
          <ContractsPanel projectId={projectId} canManage={canManage} />
        ) : null}
        {tab === "tranches" ? (
          <TranchesPanel projectId={projectId} area={area} active={data.status === "active"} />
        ) : null}
        {tab === "returns" ? (
          <ReturnsPanel
            project={data}
            isAnalyst={area === "analyst"}
            onExit={() => {
              setExiting(true);
            }}
          />
        ) : null}
        {tab === "monitoring" ? (
          <div className="flex flex-col gap-10">
            <ReportsPanel project={data} canManage={canManage} />
            <VisitsPanel projectId={projectId} canManage={canManage} />
          </div>
        ) : null}
        {tab === "overview" ? (
          <div className="flex flex-col gap-8">
            {troubles > 0 ? (
              <p className="flex items-center gap-2 text-fg">
                <TriangleAlert aria-hidden="true" className="size-5 shrink-0 text-fg-warning" />
                <Link
                  href={`${pathname}?tab=obligations`}
                  className="font-semibold text-fg-brand underline-offset-4 hover:underline"
                >
                  {t("troubles", { count: troubles })}
                </Link>
              </p>
            ) : null}
            {data.overdue_reports > 0 ? (
              <p className="flex items-center gap-2 text-fg">
                <TriangleAlert aria-hidden="true" className="size-5 shrink-0 text-fg-warning" />
                <Link
                  href={`${pathname}?tab=monitoring`}
                  className="font-semibold text-fg-brand underline-offset-4 hover:underline"
                >
                  {t("lateReports", { count: data.overdue_reports })}
                </Link>
              </p>
            ) : null}
            {data.signals.length > 0 ? (
              <section aria-labelledby="project-lagging" className="flex flex-col gap-2">
                <h2
                  id="project-lagging"
                  className="flex items-center gap-2 text-lg font-semibold text-fg"
                >
                  <TriangleAlert aria-hidden="true" className="size-5 shrink-0 text-fg-warning" />
                  {t("lagging")}
                </h2>
                <ul className="flex flex-col gap-1 text-fg">
                  {data.signals.map((signal) => (
                    <li
                      key={`${signal.metric}-${signal.period}`}
                      className="first-letter:uppercase"
                    >
                      <LagText signal={signal} />
                    </li>
                  ))}
                </ul>
                <p className="text-sm text-fg-muted">
                  {t("threshold", { threshold: numbers.format(data.signal_threshold_percent) })}
                </p>
              </section>
            ) : null}
            <MetricsEditor project={data} canEdit={canManage} />
          </div>
        ) : null}
      </TabPanel>
      {canManage ? <ExitDialog project={data} open={exiting} onOpenChange={setExiting} /> : null}
    </div>
  );
}
