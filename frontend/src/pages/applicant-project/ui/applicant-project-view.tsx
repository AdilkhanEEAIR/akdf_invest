"use client";

import { useLocale, useTranslations } from "next-intl";
import { OwnContracts } from "@/entities/contract";
import { ProjectStatus, useOwnProjects } from "@/entities/portfolio-project";
import { OwnObligations } from "@/features/obligation-submit";
import { OwnReports } from "@/features/report-submit";
import { TranchesPanel } from "@/features/tranche-manage";
import { Link } from "@/shared/i18n";
import { dateTimeFormat, numberFormat } from "@/shared/lib";
import { Breadcrumbs, EmptyState, PageHeader, QueryState } from "@/shared/ui";

export function ApplicantProjectView({ projectId }: { projectId: string }) {
  const t = useTranslations("pages.applicant-project");
  const locale = useLocale();
  const projects = useOwnProjects();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const share = numberFormat(locale, { maximumFractionDigits: 1 });
  const date = dateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const day = (value: string) => date.format(new Date(`${value}T00:00:00Z`));

  return (
    <QueryState query={projects} rows={6}>
      {({ items }) => {
        const project = items.find((item) => item.id === projectId);
        if (!project) {
          return <EmptyState illustration={null} title={t("notFound")} />;
        }
        const figures = [
          ["invested", money.format(project.invested_amount)],
          ["share", `${share.format(project.fund_share_percent)}%`],
          ["investedAt", day(project.investment_date)],
          ["exitPlanned", day(project.planned_exit_date)],
        ] as const;
        return (
          <div className="flex max-w-[60rem] flex-col gap-5">
            <PageHeader
              breadcrumbs={
                <Breadcrumbs
                  items={[{ label: t("title"), href: "/applicant/projects" }]}
                  current={project.title}
                />
              }
              title={project.title}
              description={
                project.open_obligations + project.waiting_reports > 0
                  ? t("lead", {
                      open: project.open_obligations + project.waiting_reports,
                      overdue: project.overdue_obligations + project.overdue_reports,
                    })
                  : t("leadNone")
              }
              meta={
                <>
                  <ProjectStatus status={project.status} />
                  <Link
                    href={`/applicant/applications/${project.application_id}`}
                    className="rounded-sm text-fg-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                  >
                    {t("application")}
                  </Link>
                </>
              }
            />
            <dl
              aria-label={t("figures")}
              className="grid grid-cols-2 gap-x-4 gap-y-3 @min-[48rem]:flex @min-[48rem]:gap-10"
            >
              {figures.map(([key, value]) => (
                <div key={key} className="flex min-w-0 flex-col-reverse justify-end">
                  <dt className="text-sm text-fg-muted">{t(key)}</dt>
                  <dd className="text-xl font-semibold text-fg tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <OwnReports projectId={project.id} active={project.status === "active"} />
            <OwnObligations projectId={project.id} active={project.status === "active"} />
            <TranchesPanel
              projectId={project.id}
              area="applicant"
              active={project.status === "active"}
            />
            <OwnContracts projectId={project.id} />
          </div>
        );
      }}
    </QueryState>
  );
}
