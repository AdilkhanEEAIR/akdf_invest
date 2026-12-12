"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useApplication } from "@/entities/application";
import { ConclusionView, useConclusion } from "@/entities/conclusion";
import { DecisionView, useDecision } from "@/entities/decision";
import { useLatestEvaluation } from "@/entities/rule-evaluation";
import { DecisionForm } from "@/features/decision-make";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";
import { ApplicationCardHeader, ApplicationSummary } from "@/widgets/application-card";
import { ReportsPanel } from "@/widgets/reports-panel";
import { RiskScorePanel } from "@/widgets/risk-score-panel";
import { RuleResults } from "@/widgets/rule-results";

export function BoardApplicationView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.board-application");
  const locale = useLocale();
  const application = useApplication(applicationId);
  const evaluation = useLatestEvaluation(applicationId, locale);
  const conclusion = useConclusion(applicationId);
  const decided =
    application.data?.status === "approved" || application.data?.status === "rejected";
  const decision = useDecision(applicationId, decided);
  const [now] = useState(() => new Date());

  if (application.isPending) {
    return <LoadingState rows={8} />;
  }
  if (application.isError) {
    return (
      <ErrorState
        error={application.error}
        onRetry={() => {
          void application.refetch();
        }}
      />
    );
  }
  const data = application.data;

  return (
    <div className="flex flex-col gap-6">
      <ApplicationCardHeader application={data} currentUserId={null} now={now} actions={null} />
      {decision.data ? <DecisionView decision={decision.data} /> : null}
      <ApplicationSummary application={data} />
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t("conclusion")}</h2>
        {conclusion.data ? (
          <ConclusionView conclusion={conclusion.data} />
        ) : (
          <EmptyState title={t("noConclusion")} />
        )}
      </section>
      {evaluation.data ? <RuleResults evaluation={evaluation.data} /> : null}
      <RiskScorePanel applicationId={data.id} canRecalculate={false} />
      <ReportsPanel applicationId={data.id} canGenerate={false} />
      {data.status === "committee" ? <DecisionForm application={data} /> : null}
    </div>
  );
}
