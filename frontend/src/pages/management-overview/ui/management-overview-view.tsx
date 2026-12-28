"use client";

import { Download } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { overviewExportUrl, useOverview } from "@/entities/overview";
import { usePathname, useRouter } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import {
  buttonVariants,
  ErrorState,
  LoadingState,
  PageHeader,
  surfaceClass,
  TabPanel,
  Tabs,
} from "@/shared/ui";
import {
  ManagementOverview,
  ManagementReports,
  PeriodPicker,
  presetPeriod,
  readPeriod,
  writePeriod,
  type PeriodChoice,
} from "@/widgets/management-overview";

export function ManagementOverviewView({ role }: { role: "board" | "admin" }) {
  const t = useTranslations("pages.management-overview");
  const tWidget = useTranslations("widgets.management-overview");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [today] = useState(() => new Date());
  const choice = readPeriod(searchParams, today);
  const tab = searchParams?.get("tab") === "reports" ? "reports" : "summary";
  const overview = useOverview(choice.period);
  const open = (next: PeriodChoice, nextTab: typeof tab) => {
    const suffix = nextTab === "reports" ? "&tab=reports" : "";
    router.replace(`${pathname}?${writePeriod(next)}${suffix}`);
  };

  const data = overview.data;
  let lead: string | undefined;
  if (data) {
    const overdue = data.overdue.reduce((sum, item) => sum + item.count, 0);
    const { approved, rejected } = data.decisions;
    const total = approved + rejected;
    const late =
      overdue > 0 ? tWidget("overdue.some", { count: overdue }) : tWidget("overdue.none");
    lead = `${late}, ${total > 0 ? t("leadDecisions", { approved, total }) : t("leadNoDecisions")}`;
  }

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={lead ?? t("description")} />
      <div
        className={cn(
          surfaceClass,
          "flex flex-wrap items-center justify-between gap-3 px-5 py-4 @min-[40rem]:px-6",
        )}
      >
        <PeriodPicker
          choice={choice}
          today={today}
          onChange={(next) => {
            open(next, tab);
          }}
        />
        <a
          href={overviewExportUrl(choice.period, locale)}
          className={buttonVariants({ variant: "outline" })}
          download
        >
          <Download aria-hidden="true" />
          {t("export")}
        </a>
      </div>
      <Tabs
        label={t("title")}
        tabs={[
          { id: "summary", label: t("tabs.summary") },
          { id: "reports", label: t("tabs.reports") },
        ]}
        value={tab}
        onChange={(next) => {
          open(choice, next);
        }}
      />
      <TabPanel id={tab}>
        {tab === "reports" ? (
          <ManagementReports
            period={choice.period}
            applicationHref={(id) => `/${role}/applications/${id}`}
          />
        ) : (
          <>
            {overview.isPending ? <LoadingState rows={8} /> : null}
            {overview.isError ? (
              <ErrorState
                error={overview.error}
                onRetry={() => {
                  void overview.refetch();
                }}
              />
            ) : null}
            {data ? (
              <ManagementOverview
                data={data}
                listHref={`/${role}/applications`}
                onShowYear={
                  choice.kind === "year"
                    ? undefined
                    : () => {
                        open({ kind: "year", period: presetPeriod("year", today) }, tab);
                      }
                }
              />
            ) : null}
          </>
        )}
      </TabPanel>
    </section>
  );
}
