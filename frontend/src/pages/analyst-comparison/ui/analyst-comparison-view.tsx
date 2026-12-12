"use client";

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
        className="text-muted-foreground w-fit text-sm underline-offset-4 hover:underline"
      >
        {t("back")}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title", { number })}</h1>
        <p className="rounded-md border border-sky-600/30 bg-sky-50 px-3 py-2 text-sm text-sky-950">
          {t("disclaimer")}
        </p>
      </div>
      {view.status === "pending" || view.status === "running" ? (
        <p role="status" className="text-muted-foreground text-sm">
          {t("inProgress")}
        </p>
      ) : null}
      {view.status === "failed" ? (
        <div role="alert" className="flex flex-col gap-2 text-sm">
          <p className="text-destructive">{t("failed")}</p>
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
