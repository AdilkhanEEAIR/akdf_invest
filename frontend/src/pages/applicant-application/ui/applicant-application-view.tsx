"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { openStatuses, useApplication } from "@/entities/application";
import { DecisionView, useDecision } from "@/entities/decision";
import { useLatestEvaluation } from "@/entities/rule-evaluation";
import { WithdrawApplication } from "@/features/application-withdraw";
import { DocumentChecklist } from "@/features/document-upload";
import { ApplicantInfoResponse } from "@/features/info-request";
import { Link } from "@/shared/i18n";
import { Button, ErrorState, LoadingState } from "@/shared/ui";
import { ApplicationPassport } from "@/widgets/application-card";
import { RuleResults } from "@/widgets/rule-results";
import { StatusTimeline } from "@/widgets/status-timeline";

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

  return (
    <div className="flex max-w-[70rem] flex-col gap-8">
      <ApplicationPassport
        application={data}
        parent={{ label: t("back"), href: "/applicant" }}
        now={now}
        note={
          data.status === "withdrawn" && data.withdrawal_reason
            ? t("withdrawalReason", { reason: data.withdrawal_reason })
            : undefined
        }
        actions={
          data.status === "draft" ? (
            <Button asChild>
              <Link href={`/applicant/applications/${data.id}/edit`}>{t("continue")}</Link>
            </Button>
          ) : undefined
        }
      />

      {decision.data ? <DecisionView decision={decision.data} /> : null}
      {data.status === "draft" ? null : <ApplicantInfoResponse application={data} />}

      {data.status === "draft" ? null : (
        <section
          aria-labelledby="documents-title"
          className="flex flex-col gap-4 rounded-xl border-2 border-line-card bg-surface p-6 shadow-xs"
        >
          <h2 id="documents-title" className="text-lg font-semibold text-fg">
            {t("documents")}
          </h2>
          <DocumentChecklist applicationId={data.id} editable={data.status === "info_requested"} />
        </section>
      )}

      <StatusTimeline applicationId={data.id} />

      {evaluation.data ? <RuleResults evaluation={evaluation.data} /> : null}

      {openStatuses.includes(data.status) ? <WithdrawApplication application={data} /> : null}
    </div>
  );
}
