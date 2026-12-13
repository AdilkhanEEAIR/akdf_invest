"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { AnalysisStatusBadge, type Analysis, type AnalysisKind } from "@/entities/ai-analysis";
import { Card, CardContent, CardHeader, CardTitle, Spinner } from "@/shared/ui";
import { formatDateTime } from "./format";

const errorKeys = { "ai.unavailable": "unavailable", "ai.input_changed": "input_changed" } as const;

function errorKey(code: string | null): "unavailable" | "input_changed" | "other" {
  if (code === "ai.unavailable" || code === "ai.input_changed") {
    return errorKeys[code];
  }
  return "other";
}

interface AnalysisSectionProps {
  kind: AnalysisKind;
  analysis: Analysis | undefined;
  retry?: ReactNode;
  children: ReactNode;
}

export function AnalysisSection({ kind, analysis, retry, children }: AnalysisSectionProps) {
  const t = useTranslations("widgets.ai-analysis-panel");
  const locale = useLocale();
  const titleId = `ai-${kind}-title`;

  return (
    <Card aria-labelledby={titleId}>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle id={titleId} className="text-base">
          {t(`kinds.${kind}`)}
        </CardTitle>
        <div className="flex items-center gap-2">
          {analysis ? <AnalysisStatusBadge status={analysis.status} /> : null}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {analysis === undefined ? <p className="text-fg-muted text-sm">{t("notStarted")}</p> : null}
        {analysis?.status === "pending" || analysis?.status === "running" ? (
          <div className="flex flex-col gap-2">
            <p role="status" className="inline-flex items-center gap-2 text-sm text-fg-muted">
              <Spinner className="text-fg-brand" />
              {t(`progress.${analysis.status}`)}
            </p>
            <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-sunken">
              <div className="analysis-progress h-full w-1/3 rounded-full bg-brand" />
            </div>
          </div>
        ) : null}
        {analysis?.status === "failed" ? (
          <div role="alert" className="flex flex-col gap-2 text-sm">
            <p className="text-fg-danger">{t(`errors.${errorKey(analysis.error_code)}`)}</p>
            {retry}
          </div>
        ) : null}
        {children}
        {analysis?.status === "succeeded" ? (
          <p className="text-fg-muted text-xs">
            {analysis.provider && analysis.model
              ? t("madeBy", {
                  provider: analysis.provider,
                  model: analysis.model,
                  time: formatDateTime(analysis.updated_at, locale),
                })
              : t("madeByCode", { time: formatDateTime(analysis.updated_at, locale) })}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
