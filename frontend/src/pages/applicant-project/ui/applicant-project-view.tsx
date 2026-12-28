"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { OwnContracts } from "@/entities/contract";
import { ProjectStatus, useOwnProjects } from "@/entities/portfolio-project";
import { OwnObligations } from "@/features/obligation-submit";
import { OwnReports } from "@/features/report-submit";
import { TranchesPanel } from "@/features/tranche-manage";
import { Link, usePathname, useRouter } from "@/shared/i18n";
import { cn, dayFormat, numberFormat } from "@/shared/lib";
import {
  Breadcrumbs,
  buttonVariants,
  EmptyState,
  QueryState,
  RecordHeader,
  TabPanel,
  Tabs,
} from "@/shared/ui";

const tabs = ["reports", "obligations", "tranches", "contracts"] as const;

export function ApplicantProjectView({ projectId }: { projectId: string }) {
  const t = useTranslations("pages.applicant-project");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const projects = useOwnProjects();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const share = numberFormat(locale, { maximumFractionDigits: 1 });
  const day = dayFormat(locale);
  const wanted = searchParams?.get("tab");

  return (
    <QueryState query={projects} rows={6}>
      {({ items }) => {
        const project = items.find((item) => item.id === projectId);
        if (!project) {
          return <EmptyState illustration={null} title={t("notFound")} />;
        }
        const waiting = {
          reports: project.waiting_reports,
          obligations: project.open_obligations,
          tranches: 0,
          contracts: 0,
        };
        const open = project.waiting_reports + project.open_obligations;
        const overdue = project.overdue_reports + project.overdue_obligations;
        const urgent =
          project.overdue_reports === 0 && project.overdue_obligations > 0
            ? "obligations"
            : "reports";
        const tab = tabs.find((item) => item === wanted) ?? urgent;
        const active = project.status === "active";
        const figures = [
          ["invested", money.format(project.invested_amount)],
          ["share", `${share.format(project.fund_share_percent)}%`],
          ["investedAt", day(project.investment_date)],
          ["exitPlanned", day(project.planned_exit_date)],
        ] as const;
        return (
          <div className="flex flex-col gap-6">
            <RecordHeader
              breadcrumbs={
                <Breadcrumbs
                  items={[{ label: t("title"), href: "/applicant/projects" }]}
                  current={project.title}
                />
              }
              title={project.title}
              meta={
                <>
                  <ProjectStatus status={project.status} inverse />
                  <span
                    className={cn(
                      "font-semibold",
                      overdue > 0 ? "text-fg-on-inverse-danger" : "text-fg-on-inverse",
                    )}
                  >
                    {open > 0 ? t("lead", { open, overdue }) : t("leadNone")}
                  </span>
                </>
              }
              actions={
                <Link
                  href={`/applicant/applications/${project.application_id}`}
                  className={buttonVariants({
                    variant: "outline",
                    className:
                      "border-fg-on-inverse/40 bg-transparent text-fg-on-inverse hover:bg-fg-on-inverse/10 hover:text-fg-on-inverse",
                  })}
                >
                  {t("application")}
                </Link>
              }
              figuresLabel={t("figures")}
              figures={figures.map(([key, value]) => ({ key, label: t(key), value }))}
            />
            <Tabs
              label={t("tabs.label")}
              tabs={tabs.map((id) => ({
                id,
                label:
                  waiting[id] > 0 ? `${t(`tabs.${id}`)} (${String(waiting[id])})` : t(`tabs.${id}`),
              }))}
              value={tab}
              onChange={(next) => {
                router.replace(`${pathname}?tab=${next}`);
              }}
            />
            <TabPanel id={tab}>
              {tab === "reports" ? <OwnReports projectId={project.id} active={active} /> : null}
              {tab === "obligations" ? (
                <OwnObligations projectId={project.id} active={active} />
              ) : null}
              {tab === "tranches" ? (
                <TranchesPanel projectId={project.id} area="applicant" active={active} />
              ) : null}
              {tab === "contracts" ? <OwnContracts projectId={project.id} /> : null}
            </TabPanel>
          </div>
        );
      }}
    </QueryState>
  );
}
