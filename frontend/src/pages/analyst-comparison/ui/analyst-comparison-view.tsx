"use client";

import { ArrowLeft, ScanText } from "lucide-react";
import { useTranslations } from "next-intl";
import { useComparison } from "@/entities/ai-analysis";
import { useApplication } from "@/entities/application";
import { RunAnalysisButton } from "@/features/ai-analysis-run";
import { Link } from "@/shared/i18n";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";
import { ComparisonTable } from "@/widgets/comparison-table";

export function AnalystComparisonView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.analyst-comparison");
  const application = useApplication(applicationId);
  const comparison = useComparison(applicationId);

  if (comparison.isPending) {
    return <LoadingState rows={8} />;
  }
  if (comparison.isError) {
    return (
      <ErrorState
        error={comparison.error}
        onRetry={() => {
          void comparison.refetch();
        }}
      />
    );
  }
  const view = comparison.data;
  const number = application.data?.number ?? "";
  const mismatches = view.rows.filter((row) => row.status === "mismatch").length;

  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/analyst/applications/${applicationId}?tab=ai`}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-fg-muted transition-colors duration-(--duration-fast) hover:text-fg-brand"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t("back")}
      </Link>
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-fg">{t("title", { number })}</h1>
        <p className="flex items-start gap-2 rounded-xl bg-info-soft px-4 py-3 text-sm text-fg-info">
          <ScanText aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t("disclaimer")}
        </p>
      </div>
      {view.status === "pending" || view.status === "running" ? (
        <p role="status" className="text-fg-muted text-sm">
          {t("inProgress")}
        </p>
      ) : null}
      {view.status === "failed" ? (
        <div role="alert" className="flex flex-col gap-2 text-sm">
          <p className="text-fg-danger">{t("failed")}</p>
          <RunAnalysisButton applicationId={applicationId} kinds={["comparison"]} />
        </div>
      ) : null}
      {view.rows.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <EmptyState title={t("noData")} />
          {view.status === "not_started" ? (
            <RunAnalysisButton applicationId={applicationId} />
          ) : null}
        </div>
      ) : (
        <>
          <p className="text-sm">
            {mismatches > 0
              ? t("summary", { count: mismatches, tolerance: view.tolerance_percent ?? 0 })
              : t("noMismatches", { tolerance: view.tolerance_percent ?? 0 })}
          </p>
          <ComparisonTable
            rows={view.rows}
            explanationsAvailable={view.explanations_available ?? false}
          />
        </>
      )}
    </div>
  );
}
