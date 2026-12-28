"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useApplication } from "@/entities/application";
import { DecisionView, useDecision } from "@/entities/decision";
import { useOwnProjects } from "@/entities/portfolio-project";
import { useLatestEvaluation } from "@/entities/rule-evaluation";
import { DocumentChecklist } from "@/features/document-upload";
import { ClosedInfoRequests } from "@/features/info-request";
import { Link } from "@/shared/i18n";
import { buttonVariants, ErrorState, LoadingState, Panel } from "@/shared/ui";
import { ApplicationPassport, ApplicationSummary } from "@/widgets/application-card";
import { RuleResults } from "@/widgets/rule-results";
import { StatusTimeline } from "@/widgets/status-timeline";
import { NowPanel } from "./now-panel";

export function ApplicantApplicationView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.applicant-application");
  const locale = useLocale();
  const application = useApplication(applicationId);
  const evaluation = useLatestEvaluation(
    applicationId,
    locale,
    application.data?.status === "submitted" || application.data?.status === "in_review",
  );
  const decided =
    application.data?.status === "approved" || application.data?.status === "rejected";
  const decision = useDecision(applicationId, decided);
  const projects = useOwnProjects(application.data?.status === "approved");
  const project = projects.data?.items.find((item) => item.application_id === applicationId);
  const [now] = useState(() => new Date());

  if (application.isPending) {
    return <LoadingState rows={6} />;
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

  const draft = data.status === "draft";

  return (
    <div className="grid gap-6 @min-[72rem]:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="min-w-0 @min-[72rem]:col-span-2">
        <ApplicationPassport
          application={data}
          parent={{ label: t("back"), href: "/applicant" }}
          now={now}
          note={
            data.status === "withdrawn" && data.withdrawal_reason
              ? t("withdrawalReason", { reason: data.withdrawal_reason })
              : undefined
          }
        />
      </div>
      <div className="min-w-0 @min-[72rem]:col-start-2 @min-[72rem]:row-start-2">
        <div className="@min-[72rem]:sticky @min-[72rem]:top-24">
          <NowPanel application={data} now={now} />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-6 @min-[72rem]:col-start-1 @min-[72rem]:row-start-2">
        {decision.data ? <DecisionView decision={decision.data} /> : null}
        {project ? (
          <Link
            href={`/applicant/projects/${project.id}`}
            className={buttonVariants({ size: "lg", className: "w-fit" })}
          >
            {t("project")}
          </Link>
        ) : null}
        {evaluation.data ? <RuleResults evaluation={evaluation.data} brief /> : null}
        <Panel id="documents-title" title={t("documents")}>
          {draft ? (
            <p className="text-fg-muted">{t("documentsDraft")}</p>
          ) : (
            <DocumentChecklist
              applicationId={data.id}
              editable={data.status === "info_requested"}
            />
          )}
        </Panel>
        {draft ? null : (
          <>
            <ApplicationSummary application={data} />
            <ClosedInfoRequests applicationId={data.id} />
            <StatusTimeline applicationId={data.id} />
          </>
        )}
      </div>
    </div>
  );
}
