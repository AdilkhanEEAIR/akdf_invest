"use client";

import { ScanText } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  byKind,
  resultOf,
  useAnalyses,
  type AnalysisKind,
  type ComparisonResult,
} from "@/entities/ai-analysis";
import { useDocumentItems, WorkbookCheckView } from "@/entities/document";
import { RunAnalysisButton } from "@/features/ai-analysis-run";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";
import { AnalysisSection } from "./analysis-section";
import { ClassificationView, ExtractionView, SummaryView } from "./analysis-results";
import { CompletenessView } from "./completeness-view";
import { FinancialModelView } from "./financial-model-view";

interface AiAnalysisPanelProps {
  applicationId: string;
  canRun: boolean;
  comparisonLink?: (result: ComparisonResult) => ReactNode;
}

export function AiAnalysisPanel({ applicationId, canRun, comparisonLink }: AiAnalysisPanelProps) {
  const t = useTranslations("widgets.ai-analysis-panel");
  const analyses = useAnalyses(applicationId);
  const documents = useDocumentItems(applicationId);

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
  const model = resultOf.financial_model(set.financial_model);
  const completeness = resultOf.completeness(set.completeness);
  const modelFile = documents.data?.items.find(
    (item) => item.requirement.kind === "financial_model",
  )?.versions[0];
  const countable = modelFile?.original_filename.toLowerCase().endsWith(".xlsx") ?? false;
  const mismatches = comparison?.rows.filter((row) => row.status === "mismatch").length ?? 0;

  return (
    <section aria-labelledby="ai-analysis-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex max-w-3xl flex-col gap-3">
          <h2 id="ai-analysis-title" className="text-2xl font-semibold tracking-tight text-fg">
            {t("title")}
          </h2>
          <p className="flex items-start gap-2 rounded-xl bg-info-soft px-4 py-3 text-sm text-fg-info">
            <ScanText aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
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
            kind="financial_model"
            analysis={set.financial_model}
            retry={retry("financial_model")}
            emptyText={documents.isSuccess && !countable ? t("model.noFile") : undefined}
          >
            {countable && modelFile?.check ? <WorkbookCheckView check={modelFile.check} /> : null}
            {model ? <FinancialModelView result={model} /> : null}
          </AnalysisSection>
          <AnalysisSection
            kind="completeness"
            analysis={set.completeness}
            retry={retry("completeness")}
          >
            {completeness ? <CompletenessView result={completeness} /> : null}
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
