"use client";

import { useLocale, useTranslations } from "next-intl";
import { useProject } from "@/entities/portfolio-project";
import { localizedName, useRegions, useSectors } from "@/entities/reference";
import { ExitForm } from "@/features/portfolio-exit";
import { MetricsEditor } from "@/features/portfolio-metrics-edit";
import { Link } from "@/shared/i18n";
import { ErrorState, LoadingState } from "@/shared/ui";

export function PortfolioProjectView({ projectId }: { projectId: string }) {
  const t = useTranslations("pages.portfolio-project");
  const locale = useLocale();
  const project = useProject(projectId);
  const sectors = useSectors();
  const regions = useRegions();
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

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
        className="text-muted-foreground w-fit text-sm underline-offset-4 hover:underline"
      >
        {t("back")}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{data.title}</h1>
        <p className="text-sm">
          {data.status === "exited"
            ? t("exited", { date: data.exited_at ?? "", note: data.exit_note ?? "" })
            : t("active")}
        </p>
      </div>
      <dl className="grid gap-2 sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-2 border-b py-1 text-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {data.signals.length > 0 ? (
        <section
          role="status"
          className="rounded-md border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-950"
        >
          <p className="font-medium">
            {t("signalsTitle", { threshold: numbers.format(data.signal_threshold_percent) })}
          </p>
          <ul className="list-disc pl-5">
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
