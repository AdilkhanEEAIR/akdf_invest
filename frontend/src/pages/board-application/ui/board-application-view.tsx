"use client";

import { ArrowLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useApplication } from "@/entities/application";
import { ConclusionView, useConclusion } from "@/entities/conclusion";
import { DecisionView, useDecision } from "@/entities/decision";
import { useLatestEvaluation } from "@/entities/rule-evaluation";
import { DecisionForm } from "@/features/decision-make";
import { Link } from "@/shared/i18n";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";
import { ApplicationCardHeader, ApplicationSummary } from "@/widgets/application-card";
import { ReportsPanel } from "@/widgets/reports-panel";
import { ReviewPath } from "@/widgets/review-path";
import { RiskScorePanel } from "@/widgets/risk-score-panel";
import { RuleResults } from "@/widgets/rule-results";

export function BoardApplicationView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.board-application");
  const locale = useLocale();
  const application = useApplication(applicationId);
  const evaluation = useLatestEvaluation(
    applicationId,
    locale,
    application.data?.status === "submitted" || application.data?.status === "in_review",
  );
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
      <Link
        href="/board/queue"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-fg-muted transition-colors duration-(--duration-fast) hover:text-fg-brand"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t("back")}
      </Link>
      <ApplicationCardHeader application={data} currentUserId={null} now={now} actions={null} />
      {data.current_stage ? <ReviewPath applicationId={data.id} /> : null}
      <div className="grid items-start gap-6 @min-[80rem]:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-8">
          <ApplicationSummary application={data} />
          <section className="flex flex-col gap-3">
            <h2 className="text-2xl font-semibold tracking-tight text-fg">{t("conclusion")}</h2>
            {conclusion.data ? (
              <ConclusionView conclusion={conclusion.data} />
            ) : (
              <EmptyState title={t("noConclusion")} />
            )}
          </section>
          {evaluation.data ? <RuleResults evaluation={evaluation.data} /> : null}
          <RiskScorePanel applicationId={data.id} canRecalculate={false} />
          <ReportsPanel applicationId={data.id} canGenerate={false} />
        </div>
        <aside className="flex flex-col gap-4 @min-[80rem]:sticky @min-[80rem]:top-24">
          {decision.data ? <DecisionView decision={decision.data} /> : null}
          {data.status === "committee" ? <DecisionForm application={data} /> : null}
        </aside>
      </div>
    </div>
  );
}
