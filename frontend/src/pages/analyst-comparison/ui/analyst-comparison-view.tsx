"use client";

import { ScanText } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useComparison } from "@/entities/ai-analysis";
import { useApplication } from "@/entities/application";
import { RunAnalysisButton } from "@/features/ai-analysis-run";
import { Link } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import { Breadcrumbs, ErrorState, LoadingState, PageHeader } from "@/shared/ui";
import { ComparisonTable } from "@/widgets/comparison-table";

export function AnalystComparisonView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.analyst-comparison");
  const application = useApplication(applicationId);
  const comparison = useComparison(applicationId);
  const [onlyDifferent, setOnlyDifferent] = useState(true);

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

  const differing = view.rows.filter((row) => row.status === "mismatch");
  const narrowed = onlyDifferent && mismatches > 0;
  const tolerance = view.tolerance_percent ?? 0;

  return (
    <div className="flex max-w-[70rem] flex-col gap-5">
      <PageHeader
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: t("board"), href: "/analyst/pipeline" },
              { label: number || t("card"), href: `/analyst/applications/${applicationId}?tab=ai` },
            ]}
            current={t("crumb")}
          />
        }
        title={t("title")}
        description={
          view.rows.length > 0
            ? mismatches > 0
              ? t("summary", { count: mismatches, total: view.rows.length, tolerance })
              : t("noMismatches", { tolerance })
            : undefined
        }
        actions={
          mismatches > 0 ? (
            <div
              role="group"
              aria-label={t("scope")}
              className="inline-flex rounded-full border border-line-field bg-surface p-0.5"
            >
              {([false, true] as const).map((only) => (
                <button
                  key={String(only)}
                  type="button"
                  aria-pressed={onlyDifferent === only}
                  onClick={() => {
                    setOnlyDifferent(only);
                  }}
                  className={cn(
                    "min-h-8 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand",
                    onlyDifferent === only
                      ? "bg-brand text-fg-on-brand"
                      : "text-fg hover:text-fg-brand",
                  )}
                >
                  {t(only ? "onlyDifferent" : "all")}
                </button>
              ))}
            </div>
          ) : undefined
        }
      />
      <p className="flex items-start gap-2 text-sm text-fg-muted">
        <ScanText aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {t("disclaimer")}
      </p>
      {view.status === "pending" || view.status === "running" ? (
        <p role="status" className="text-sm text-fg-muted">
          {t("inProgress")}
        </p>
      ) : null}
      {view.status === "failed" ? (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm">
          <p className="text-fg-danger">{t("failed")}</p>
          <RunAnalysisButton applicationId={applicationId} kinds={["comparison"]} />
        </div>
      ) : null}
      {view.rows.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-fg">{t("noData")}</p>
          {view.status === "not_started" ? (
            <div className="flex flex-wrap items-center gap-3">
              <RunAnalysisButton applicationId={applicationId} />
              <Link
                href={`/analyst/applications/${applicationId}?tab=ai`}
                className="rounded text-sm font-medium text-fg-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
              >
                {t("toAnalysis")}
              </Link>
            </div>
          ) : null}
        </div>
      ) : (
        <ComparisonTable
          rows={narrowed ? differing : view.rows}
          explanationsAvailable={view.explanations_available ?? false}
        />
      )}
    </div>
  );
}
