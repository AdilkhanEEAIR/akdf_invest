"use client";

import { ArrowLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useApplication } from "@/entities/application";
import { CommentList, useComments } from "@/entities/comment";
import { useLatestEvaluation } from "@/entities/rule-evaluation";
import { useCurrentSession } from "@/entities/session";
import { useVoting } from "@/entities/voting";
import { AssignButton } from "@/features/application-assign";
import { CommentForm } from "@/features/comment-add";
import { DocumentReview } from "@/features/document-review";
import { ConclusionEditor } from "@/features/conclusion-edit";
import { AnalystInfoRequest } from "@/features/info-request";
import { RerunRulesButton } from "@/features/rule-evaluation-rerun";
import { SendToCommitteeButton } from "@/features/send-to-committee";
import { StageActions } from "@/features/stage-advance";
import { Link, usePathname, useRouter } from "@/shared/i18n";
import { buttonVariants, EmptyState, ErrorState, LoadingState, TabPanel, Tabs } from "@/shared/ui";
import {
  ApplicationCardHeader,
  ApplicationFormData,
  ApplicationSummary,
} from "@/widgets/application-card";
import { AiAnalysisPanel } from "@/widgets/ai-analysis-panel";
import { ReviewPath } from "@/widgets/review-path";
import { RiskScorePanel } from "@/widgets/risk-score-panel";
import { RuleResults } from "@/widgets/rule-results";
import { StatusTimeline } from "@/widgets/status-timeline";
import { ClosedRounds } from "@/widgets/voting-panel";

const analystTabs = [
  "summary",
  "form",
  "documents",
  "ai",
  "rules",
  "risk",
  "comments",
  "history",
] as const;
type AnalystTab = (typeof analystTabs)[number];

function isAnalystTab(value: string | null | undefined): value is AnalystTab {
  return analystTabs.some((tab) => tab === value);
}

export function AnalystApplicationView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.analyst-application");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const session = useCurrentSession();
  const application = useApplication(applicationId);
  const evaluation = useLatestEvaluation(
    applicationId,
    locale,
    application.data?.status === "submitted" || application.data?.status === "in_review",
  );
  const comments = useComments(applicationId);
  const voting = useVoting(applicationId);
  const [now] = useState(() => new Date());
  const requested = searchParams?.get("tab");
  const tab: AnalystTab = isAnalystTab(requested) ? requested : "summary";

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
  const userId = session.data?.user.id ?? null;
  const panels: Record<AnalystTab, ReactNode> = {
    summary: (
      <div className="flex flex-col gap-6">
        <ApplicationSummary application={data} />
        <ConclusionEditor application={data} />
        <ClosedRounds
          rounds={voting.data?.rounds ?? []}
          protocolHref={`/analyst/applications/${data.id}/reports`}
        />
      </div>
    ),
    ai: (
      <AiAnalysisPanel
        applicationId={data.id}
        canRun
        comparisonLink={() => (
          <Link
            href={`/analyst/applications/${data.id}/compare`}
            className="font-semibold text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:decoration-current"
          >
            {t("openComparison")}
          </Link>
        )}
      />
    ),
    form: <ApplicationFormData application={data} />,
    documents: <DocumentReview application={data} />,
    rules: evaluation.data ? (
      <RuleResults evaluation={evaluation.data} />
    ) : (
      <EmptyState title={t("noEvaluation")} />
    ),
    risk: <RiskScorePanel applicationId={data.id} canRecalculate />,
    comments: (
      <div className="flex flex-col gap-4">
        {comments.data && comments.data.length > 0 ? (
          <CommentList comments={comments.data} />
        ) : (
          <EmptyState title={t("noComments")} />
        )}
        <CommentForm applicationId={data.id} />
      </div>
    ),
    history: <StatusTimeline applicationId={data.id} />,
  };

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/analyst/pipeline"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-fg-muted transition-colors duration-(--duration-fast) hover:text-fg-brand"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t("back")}
      </Link>
      <ApplicationCardHeader
        application={data}
        currentUserId={userId}
        now={now}
        actions={
          <>
            <AssignButton application={data} currentUserId={userId} />
            <RerunRulesButton applicationId={data.id} />
            <SendToCommitteeButton application={data} />
            <Link
              href={`/analyst/applications/${data.id}/reports`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t("openReports")}
            </Link>
          </>
        }
      />
      {data.current_stage ? (
        <ReviewPath applicationId={data.id} actions={<StageActions application={data} />} />
      ) : null}
      <AnalystInfoRequest application={data} />
      <Tabs
        label={t("tabsLabel")}
        tabs={analystTabs.map((id) => ({ id, label: t(`tabs.${id}`) }))}
        value={tab}
        onChange={(next) => {
          router.replace(next === "summary" ? pathname : `${pathname}?tab=${next}`);
        }}
      />
      <TabPanel id={tab}>{panels[tab]}</TabPanel>
    </div>
  );
}
