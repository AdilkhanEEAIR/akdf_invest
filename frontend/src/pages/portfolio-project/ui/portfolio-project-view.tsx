"use client";

import { ArrowLeft, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useProject } from "@/entities/portfolio-project";
import { localizedName, useRegions, useSectors } from "@/entities/reference";
import { ExitForm } from "@/features/portfolio-exit";
import { MetricsEditor } from "@/features/portfolio-metrics-edit";
import { Link } from "@/shared/i18n";
import { ErrorState, LoadingState, PageHeader } from "@/shared/ui";
import { numberFormat } from "@/shared/lib";

export function PortfolioProjectView({ projectId }: { projectId: string }) {
  const t = useTranslations("pages.portfolio-project");
  const locale = useLocale();
  const project = useProject(projectId);
  const sectors = useSectors();
  const regions = useRegions();
  const numbers = numberFormat(locale, { maximumFractionDigits: 1 });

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
  const sector = (sectors.data ?? []).find((item) => item.id === data.sector_id);
  const region = (regions.data ?? []).find((item) => item.id === data.region_id);
  const facts = [
    [t("organization"), data.organization_name ?? "—"],
    [t("application"), data.application_number ?? "—"],
    [t("sector"), sector ? localizedName(sector, locale) : "—"],
    [t("region"), region ? localizedName(region, locale) : "—"],
    [t("invested"), `${numbers.format(data.invested_amount)} USD`],
    [t("share"), `${numbers.format(data.fund_share_percent)}%`],
    [t("jobs"), numbers.format(data.planned_jobs)],
    [t("dates"), `${data.investment_date} → ${data.planned_exit_date}`],
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/analyst/portfolio"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-fg-muted transition-colors duration-(--duration-fast) hover:text-fg-brand"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t("back")}
      </Link>
      <PageHeader
        title={data.title}
        description={
          data.status === "exited"
            ? t("exited", { date: data.exited_at ?? "", note: data.exit_note ?? "" })
            : t("active")
        }
      />
      <dl className="grid gap-px overflow-hidden rounded-xl border-2 border-line-card bg-line shadow-xs @min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse gap-1 bg-surface p-4">
            <dt className="text-sm text-fg-muted">{label}</dt>
            <dd className="font-semibold text-fg tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {data.signals.length > 0 ? (
        <section
          role="status"
          className="flex flex-col gap-2 rounded-2xl bg-warning-soft p-5 text-sm text-fg-warning"
        >
          <p className="flex items-center gap-2 font-semibold">
            <TriangleAlert aria-hidden="true" className="size-4" />
            {t("signalsTitle", { threshold: numbers.format(data.signal_threshold_percent) })}
          </p>
          <ul className="list-disc pl-11">
            {data.signals.map((signal) => (
              <li key={`${signal.metric}-${signal.period}`}>
                {t("signal", {
                  metric: t(`metrics.${signal.metric}`),
                  period: signal.period,
                  plan: numbers.format(signal.plan_value),
                  fact: numbers.format(signal.fact_value),
                  deviation: numbers.format(signal.deviation_percent),
                })}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <MetricsEditor
        key={data.metrics.map((row) => `${row.period}${row.metric}`).join()}
        project={data}
      />
      <ExitForm project={data} />
    </div>
  );
}
