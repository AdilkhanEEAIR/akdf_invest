"use client";

import { Download, FileText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatSize } from "@/entities/document";
import { reportDownloadUrl, useReports, type Report } from "@/entities/report";
import { GenerateReportButtons } from "@/features/report-generate";
import { cn, dateTimeFormat } from "@/shared/lib";
import { buttonVariants, EmptyState, ErrorState, LoadingState } from "@/shared/ui";

const statusStyles: Record<Report["status"], string> = {
  pending: "bg-info-soft text-fg-info",
  ready: "bg-success-soft text-fg-success",
  failed: "bg-danger-soft text-fg-danger",
};

interface ReportsPanelProps {
  applicationId: string;
  canGenerate: boolean;
}

export function ReportsPanel({ applicationId, canGenerate }: ReportsPanelProps) {
  const t = useTranslations("widgets.reports-panel");
  const locale = useLocale();
  const reports = useReports(applicationId);
  const dates = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <section aria-labelledby="reports-title" className="flex flex-col gap-4">
      <h2 id="reports-title" className="text-2xl font-semibold tracking-tight text-fg">
        {t("title")}
      </h2>
      {canGenerate ? (
        <div className="flex flex-col gap-2">
          <p className="text-fg-muted text-sm">{t("hint")}</p>
          <GenerateReportButtons applicationId={applicationId} />
        </div>
      ) : (
        <GenerateReportButtons applicationId={applicationId} protocolOnly />
      )}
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
        <ul
          className="flex flex-col divide-y divide-line rounded-xl border-2 border-line-card bg-surface shadow-xs"
          aria-label={t("listLabel")}
        >
          {reports.data.map((report) => (
            <li key={report.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-fg-brand">
                  <FileText aria-hidden="true" className="size-5" />
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="font-semibold text-fg">{t(`kinds.${report.kind}`)}</span>
                  <span className="text-fg-muted text-xs">
                    {dates.format(new Date(report.created_at))}
                    {report.size_bytes !== null
                      ? ` · ${formatSize(report.size_bytes, locale)}`
                      : ""}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    statusStyles[report.status],
                  )}
                >
                  {t(`statuses.${report.status}`)}
                </span>
                {report.status === "ready" && report.filename ? (
                  <a
                    href={reportDownloadUrl(report.id)}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                    download={report.filename}
                  >
                    <Download aria-hidden="true" />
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
