"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatSize } from "@/entities/document";
import { reportDownloadUrl, useReports, type Report } from "@/entities/report";
import { GenerateReportButtons } from "@/features/report-generate";
import { cn } from "@/shared/lib";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";

const statusStyles: Record<Report["status"], string> = {
  pending: "bg-sky-100 text-sky-900",
  ready: "bg-emerald-100 text-emerald-900",
  failed: "bg-red-100 text-red-900",
};

interface ReportsPanelProps {
  applicationId: string;
  canGenerate: boolean;
}

export function ReportsPanel({ applicationId, canGenerate }: ReportsPanelProps) {
  const t = useTranslations("widgets.reports-panel");
  const locale = useLocale();
  const reports = useReports(applicationId);
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <section aria-labelledby="reports-title" className="flex flex-col gap-4">
      <h2 id="reports-title" className="text-xl font-semibold tracking-tight">
        {t("title")}
      </h2>
      {canGenerate ? (
        <div className="flex flex-col gap-2">
          <p className="text-muted-foreground text-sm">{t("hint")}</p>
          <GenerateReportButtons applicationId={applicationId} />
        </div>
      ) : null}
      {reports.isPending ? <LoadingState rows={3} /> : null}
      {reports.isError ? (
        <ErrorState
          error={reports.error}
          onRetry={() => {
            void reports.refetch();
          }}
        />
      ) : null}
      {reports.data?.length === 0 ? <EmptyState title={t("empty")} /> : null}
      {reports.data && reports.data.length > 0 ? (
        <ul className="flex flex-col divide-y rounded-lg border" aria-label={t("listLabel")}>
          {reports.data.map((report) => (
            <li key={report.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="flex flex-col gap-1">
                <span className="font-medium">{t(`kinds.${report.kind}`)}</span>
                <span className="text-muted-foreground text-xs">
                  {dates.format(new Date(report.created_at))}
                  {report.size_bytes !== null ? ` · ${formatSize(report.size_bytes, locale)}` : ""}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-medium",
                    statusStyles[report.status],
                  )}
                >
                  {t(`statuses.${report.status}`)}
                </span>
                {report.status === "ready" && report.filename ? (
                  <a
                    href={reportDownloadUrl(report.id)}
                    className="text-primary font-medium underline-offset-4 hover:underline"
                    download={report.filename}
                  >
                    {t("download", { name: report.filename })}
                  </a>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
