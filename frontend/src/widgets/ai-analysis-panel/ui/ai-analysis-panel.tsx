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
import { useDocumentItems, WorkbookCheckView } from "@/entities/document";
import { RunAnalysisButton } from "@/features/ai-analysis-run";
import { cn } from "@/shared/lib";
import {
  EmptyState,
  ErrorState,
  liftClass,
  LoadingState,
  riseStyle,
  StateGlyph,
  surfaceClass,
} from "@/shared/ui";
import { AnalysisSection } from "./analysis-section";
import { ClassificationView, ExtractionView, SummaryView } from "./analysis-results";
import { BankStatementView } from "./bank-statement-view";
import { CompletenessView } from "./completeness-view";
import { FinancialModelView } from "./financial-model-view";

const kindOrder = [
  "summary",
  "financial_model",
  "bank_statement",
  "completeness",
  "classification",
  "extraction",
  "comparison",
] as const satisfies readonly AnalysisKind[];

const looks = {
  failed: { tone: "bad", state: "failed" },
  running: { tone: "info", state: 0.5 },
  flagged: { tone: "warning", state: "attention" },
  clear: { tone: "good", state: "done" },
  none: { tone: "none", state: 0 },
} as const;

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
  const statement = resultOf.bank_statement(set.bank_statement);
  const statementFile = documents.data?.items.find(
    (item) => item.requirement.code === "bank_statements",
  )?.versions[0];
  const modelFile = documents.data?.items.find(
    (item) => item.requirement.kind === "financial_model",
  )?.versions[0];
  const countable = modelFile?.original_filename.toLowerCase().endsWith(".xlsx") ?? false;
  const mismatches = comparison?.rows.filter((row) => row.status === "mismatch").length ?? 0;
  const classification = resultOf.classification(set.classification);
  const findings = countable ? (modelFile?.check?.findings.length ?? 0) : 0;
  const weak = summary?.weaknesses.length ?? 0;
  const found = extraction
    ? Object.values(extraction.indicators).filter((indicator) => indicator.value !== null).length
    : 0;
  const details: Record<AnalysisKind, { state: string; flagged: boolean } | null> = {
    summary: summary ? { state: t("states.weaknesses", { count: weak }), flagged: weak > 0 } : null,
    financial_model: model
      ? {
          state:
            model.below_minimum === true
              ? t("states.irrBelow")
              : t("states.findings", { count: findings }),
          flagged: model.below_minimum === true || findings > 0,
        }
      : null,
    bank_statement: statement
      ? {
          state: statement.problem
            ? t("states.notCounted")
            : statement.reconciliation === "mismatch"
              ? t("states.balanceBroken")
              : t("states.emptyMonths", { count: statement.empty_months }),
          flagged:
            statement.problem !== null ||
            statement.reconciliation === "mismatch" ||
            statement.empty_months > 0,
        }
      : null,
    completeness: completeness
      ? {
          state: t("states.sections", {
            present: completeness.counts.present,
            total: completeness.sections.length,
          }),
          flagged: completeness.counts.present < completeness.sections.length,
        }
      : null,
    classification: classification
      ? {
          state: t("states.signals", { count: classification.signals.length }),
          flagged: classification.signals.length > 0 || classification.matches_form === false,
        }
      : null,
    extraction: extraction
      ? {
          state: t("states.indicators", { count: found }),
          flagged: extraction.conflicts.length > 0,
        }
      : null,
    comparison: comparison
      ? { state: t("states.mismatches", { count: mismatches }), flagged: mismatches > 0 }
      : null,
  };
  const overview = kindOrder
    .map((kind) => {
      const analysis = set[kind];
      const detail = details[kind];
      if (analysis?.status === "failed") {
        return { kind, state: t("states.failed"), flagged: true, look: looks.failed };
      }
      if (analysis?.status === "pending" || analysis?.status === "running") {
        return { kind, state: t("states.running"), flagged: false, look: looks.running };
      }
      return detail
        ? { kind, ...detail, look: detail.flagged ? looks.flagged : looks.clear }
        : { kind, state: t("states.none"), flagged: false, look: looks.none };
    })
    .sort((first, second) => Number(second.flagged) - Number(first.flagged));

  return (
    <section aria-labelledby="ai-analysis-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex max-w-3xl flex-col gap-1">
          <h2 id="ai-analysis-title" className="text-lg font-semibold text-fg">
            {t("title")}
          </h2>
          <p className="text-sm text-fg-muted">{t("disclaimer")}</p>
        </div>
        {canRun ? <RunAnalysisButton applicationId={applicationId} /> : null}
      </div>
      {analyses.data.length === 0 ? (
        <EmptyState title={t("empty")} illustration={null} />
      ) : (
        <>
          <nav aria-label={t("kindsLabel")}>
            <ul className="grid gap-3 @min-[40rem]:grid-cols-2 @min-[90rem]:grid-cols-3">
              {overview.map((item, index) => (
                <li key={item.kind} className="rise flex" style={riseStyle(index)}>
                  <a
                    href={`#ai-${item.kind}-title`}
                    className={cn(
                      surfaceClass,
                      liftClass,
                      "group flex w-full items-start gap-3 p-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand",
                    )}
                  >
                    <StateGlyph {...item.look} className="mt-1" />
                    <span className="flex min-w-0 flex-col">
                      <span className="font-semibold text-fg group-hover:text-fg-brand">
                        {t(`kinds.${item.kind}`)}
                      </span>
                      <span
                        className={item.flagged ? "font-medium text-fg-warning" : "text-fg-muted"}
                      >
                        {item.state}
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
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
            kind="bank_statement"
            analysis={set.bank_statement}
            retry={retry("bank_statement")}
            emptyText={documents.isSuccess && !statementFile ? t("statement.noFile") : undefined}
          >
            {statement ? <BankStatementView result={statement} /> : null}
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
