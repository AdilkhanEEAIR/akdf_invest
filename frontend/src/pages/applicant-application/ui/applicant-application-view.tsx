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
import { buttonVariants, ErrorState, LoadingState } from "@/shared/ui";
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
    <div className="grid max-w-[70rem] gap-x-7 gap-y-8 @min-[78rem]:grid-cols-[minmax(0,1fr)_18.75rem] @min-[78rem]:grid-rows-[auto_1fr]">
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
      <div className="@min-[78rem]:col-start-2 @min-[78rem]:row-span-2 @min-[78rem]:row-start-1">
        <div className="@min-[78rem]:sticky @min-[78rem]:top-24">
          <NowPanel application={data} now={now} />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-10">
        {decision.data ? <DecisionView decision={decision.data} /> : null}
        {project ? (
          <Link
            href={`/applicant/projects/${project.id}`}
            className={buttonVariants({ className: "w-fit" })}
          >
            {t("project")}
          </Link>
        ) : null}
        <section aria-labelledby="documents-title" className="flex flex-col gap-4">
          <h2 id="documents-title" className="text-lg font-semibold text-fg">
            {t("documents")}
          </h2>
          {draft ? (
            <p className="text-sm text-fg-muted">{t("documentsDraft")}</p>
          ) : (
            <DocumentChecklist
              applicationId={data.id}
              editable={data.status === "info_requested"}
            />
          )}
        </section>
        {evaluation.data ? <RuleResults evaluation={evaluation.data} brief /> : null}
        {draft ? null : (
          <>
            <section aria-labelledby="about-title" className="flex flex-col gap-4">
              <h2 id="about-title" className="text-lg font-semibold text-fg">
                {t("about")}
              </h2>
              <ApplicationSummary application={data} heading="h3" />
            </section>
            <ClosedInfoRequests applicationId={data.id} />
            <StatusTimeline applicationId={data.id} />
          </>
        )}
      </div>
    </div>
  );
}
