"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  byKind,
  resultOf,
  useAnalyses,
  type AnalysisKind,
  type ComparisonResult,
} from "@/entities/ai-analysis";
import { RunAnalysisButton } from "@/features/ai-analysis-run";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";
import { AnalysisSection } from "./analysis-section";
import { ClassificationView, ExtractionView, SummaryView } from "./analysis-results";

interface AiAnalysisPanelProps {
  applicationId: string;
  canRun: boolean;
  comparisonLink?: (result: ComparisonResult) => ReactNode;
}

export function AiAnalysisPanel({ applicationId, canRun, comparisonLink }: AiAnalysisPanelProps) {
  const t = useTranslations("widgets.ai-analysis-panel");
  const analyses = useAnalyses(applicationId);

  if (analyses.isPending) {
    return <LoadingState rows={6} />;
  }
  if (analyses.isError) {
    return (
      <ErrorState
        error={analyses.error}
        onRetry={() => {
          void analyses.refetch();
        }}
      />
    );
  }
  const set = byKind(analyses.data);
  const retry = (kind: AnalysisKind) =>
    canRun ? <RunAnalysisButton applicationId={applicationId} kinds={[kind]} /> : undefined;
  const summary = resultOf.summary(set.summary);
  const extraction = resultOf.extraction(set.extraction);
  const comparison = resultOf.comparison(set.comparison);
  const mismatches = comparison?.rows.filter((row) => row.status === "mismatch").length ?? 0;

  return (
    <section aria-labelledby="ai-analysis-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="ai-analysis-title" className="text-xl font-semibold tracking-tight">
            {t("title")}
          </h2>
          <p className="rounded-md border border-sky-600/30 bg-sky-50 px-3 py-2 text-sm text-sky-950">
            {t("disclaimer")}
          </p>
        </div>
        {canRun ? <RunAnalysisButton applicationId={applicationId} /> : null}
      </div>
      {analyses.data.length === 0 ? (
        <EmptyState title={t("empty")} />
      ) : (
        <>
          <AnalysisSection kind="summary" analysis={set.summary} retry={retry("summary")}>
            {summary ? <SummaryView result={summary} /> : null}
          </AnalysisSection>
          <AnalysisSection
            kind="classification"
            analysis={set.classification}
            retry={retry("classification")}
          >
            {set.classification?.status === "pending" ||
            set.classification?.status === "running" ? null : (
              <ClassificationView result={resultOf.classification(set.classification)} />
            )}
          </AnalysisSection>
          <AnalysisSection kind="extraction" analysis={set.extraction} retry={retry("extraction")}>
            {extraction ? <ExtractionView result={extraction} /> : null}
          </AnalysisSection>
          <AnalysisSection kind="comparison" analysis={set.comparison} retry={retry("comparison")}>
            {comparison ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p>
                  {mismatches > 0
                    ? t("comparison.mismatches", { count: mismatches })
                    : t("comparison.noMismatches")}
                </p>
                {comparisonLink?.(comparison)}
              </div>
            ) : null}
          </AnalysisSection>
        </>
      )}
    </section>
  );
}
