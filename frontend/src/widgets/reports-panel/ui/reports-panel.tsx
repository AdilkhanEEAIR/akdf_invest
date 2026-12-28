"use client";

import {
  Archive,
  Download,
  FileSpreadsheet,
  FileText,
  Mail,
  Presentation,
  ScrollText,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useApplication } from "@/entities/application";
import { formatSize } from "@/entities/document";
import {
  analystReportKinds,
  DOSSIER_KEPT_DAYS,
  reportDownloadUrl,
  useReports,
  type Report,
  type ReportKind,
} from "@/entities/report";
import { useVoting } from "@/entities/voting";
import { GenerateReportButton } from "@/features/report-generate";
import { API_PREFIX } from "@/shared/api";
import { cn, dateTimeFormat } from "@/shared/lib";
import {
  buttonVariants,
  ErrorState,
  LoadingState,
  riseStyle,
  Spinner,
  surfaceClass,
} from "@/shared/ui";

const icons: Record<ReportKind, LucideIcon> = {
  excel_export: FileSpreadsheet,
  memorandum: FileText,
  presentation: Presentation,
  board_protocol: ScrollText,
  dossier: Archive,
};

interface ReportsPanelProps {
  applicationId: string;
  canGenerate: boolean;
}

export function ReportsPanel({ applicationId, canGenerate }: ReportsPanelProps) {
  const t = useTranslations("widgets.reports-panel");
  const locale = useLocale();
  const reports = useReports(applicationId);
  const voting = useVoting(applicationId);
  const application = useApplication(applicationId);
  const status = application.data?.status;
  const dates = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const days = dateTimeFormat(locale, { day: "numeric", month: "short" });
  const finished = voting.data?.rounds.some((round) => round.closed_at !== null) ?? false;

  if (reports.isPending) {
    return <LoadingState rows={3} />;
  }
  if (reports.isError) {
    return (
      <ErrorState
        error={reports.error}
        onRetry={() => {
          void reports.refetch();
        }}
      />
    );
  }
  const all = [...reports.data].sort((first, second) =>
    second.created_at.localeCompare(first.created_at),
  );
  const latest = new Map<ReportKind, Report>();
  for (const report of all) {
    if (!latest.has(report.kind)) {
      latest.set(report.kind, report);
    }
  }
  const older = all.filter(
    (report) => latest.get(report.kind) !== report && report.status === "ready",
  );
  const generating = (kind: ReportKind) => (kind === "board_protocol" ? finished : canGenerate);
  const kinds: ReportKind[] = [...analystReportKinds, "board_protocol", "dossier"];
  const shown = kinds.filter((kind) => latest.has(kind) || generating(kind));
  const nothing = analystReportKinds.every((kind) => !latest.has(kind));

  const keptUntil = (report: Report) => {
    if (report.kind !== "dossier" || report.status !== "ready") {
      return "";
    }
    const last = new Date(report.updated_at);
    last.setDate(last.getDate() + DOSSIER_KEPT_DAYS);
    return ` · ${t("keptUntil", { date: days.format(last) })}`;
  };

  const download = (report: Report) =>
    report.status === "ready" && report.filename ? (
      <a
        href={reportDownloadUrl(report.id)}
        className={buttonVariants({ variant: "outline", size: "sm" })}
        download={report.filename}
        aria-label={t("download", { name: report.filename })}
      >
        <Download aria-hidden="true" />
        {t("downloadShort")}
      </a>
    ) : null;

  return (
    <section aria-labelledby="reports-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="reports-title" className="text-lg font-semibold text-fg">
          {t("title")}
        </h2>
        {canGenerate ? <p className="max-w-2xl text-sm text-fg-muted">{t("hint")}</p> : null}
      </div>
      {shown.length === 0 ? <p className="text-sm text-fg-muted">{t("empty")}</p> : null}
      <ul aria-label={t("listLabel")} className="grid gap-4 empty:hidden @min-[56rem]:grid-cols-2">
        {shown.map((kind, index) => {
          const report = latest.get(kind);
          const Icon = icons[kind];
          const first = !report;
          const primary =
            first &&
            (nothing ? kind === "memorandum" : analystReportKinds.some((item) => item === kind));
          return (
            <li
              key={kind}
              data-kind={kind}
              style={riseStyle(index)}
              className={cn(surfaceClass, "rise flex flex-col justify-between gap-5 p-5")}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-fg-brand">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-semibold text-fg">{t(`kinds.${kind}`)}</span>
                  <span className="text-sm text-fg-muted">{t(`inside.${kind}`)}</span>
                  <span className="text-xs text-fg-muted">
                    {report
                      ? report.status === "failed"
                        ? t("failedAt", { date: dates.format(new Date(report.created_at)) })
                        : t("madeAt", {
                            date: dates.format(new Date(report.created_at)),
                            size:
                              report.size_bytes === null
                                ? ""
                                : ` · ${formatSize(report.size_bytes, locale)}`,
                          }) + keptUntil(report)
                      : t("never")}
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-start gap-2 pl-13">
                {report?.status === "pending" ? (
                  <p
                    role="status"
                    className="inline-flex min-h-9 items-center gap-2 text-sm text-fg-muted"
                  >
                    <Spinner className="text-fg-brand" />
                    {t("statuses.pending")}
                  </p>
                ) : (
                  <>
                    {report ? download(report) : null}
                    {generating(kind) ? (
                      <GenerateReportButton
                        applicationId={applicationId}
                        kind={kind}
                        mode={first ? "first" : report.status === "failed" ? "retry" : "again"}
                        variant={primary ? "default" : first ? "outline" : "ghost"}
                      />
                    ) : null}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {status === "approved" || status === "rejected" ? (
        <div
          className={cn(
            surfaceClass,
            "flex flex-col gap-3 p-5 @min-[48rem]:flex-row @min-[48rem]:items-center @min-[48rem]:justify-between",
          )}
        >
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-fg-brand">
              <Mail aria-hidden="true" className="size-5" />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="font-semibold text-fg">{t("letter.name")}</span>
              <span className="text-sm text-fg-muted">{t("letter.inside")}</span>
            </div>
          </div>
          <a
            href={`${API_PREFIX}/applications/${applicationId}/decision-letter?locale=${locale}`}
            className={buttonVariants({
              variant: "outline",
              size: "sm",
              className: "ml-13 w-fit @min-[48rem]:ml-0",
            })}
            download
            aria-label={t("letter.download")}
          >
            <Download aria-hidden="true" />
            {t("downloadShort")}
          </a>
        </div>
      ) : null}
      {older.length > 0 ? (
        <details className="group/older">
          <summary className="cursor-pointer list-none rounded py-1 text-sm font-medium text-fg-brand underline decoration-transparent underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand [&::-webkit-details-marker]:hidden">
            {t("older", { count: older.length })}
          </summary>
          <ul className="mt-2 flex flex-col">
            {older.map((report) => (
              <li
                key={report.id}
                className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2.5 text-sm"
              >
                <span className="text-fg">
                  {t(`kinds.${report.kind}`)}
                  <span className="text-fg-muted">
                    {" · "}
                    {dates.format(new Date(report.created_at))}
                  </span>
                </span>
                {download(report)}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
