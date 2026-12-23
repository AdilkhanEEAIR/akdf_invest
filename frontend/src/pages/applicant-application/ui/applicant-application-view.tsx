"use client";

import { ArrowLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { openStatuses, StatusBadge, useApplication } from "@/entities/application";
import { DecisionView, useDecision } from "@/entities/decision";
import { DocumentList, useDocuments } from "@/entities/document";
import { localizedName, useSectors } from "@/entities/reference";
import { useLatestEvaluation } from "@/entities/rule-evaluation";
import { WithdrawApplication } from "@/features/application-withdraw";
import { DocumentUploader } from "@/features/document-upload";
import { ApplicantInfoResponse } from "@/features/info-request";
import { Link } from "@/shared/i18n";
import { Button, ErrorState, LoadingState, PageHeader, UpdatedMark } from "@/shared/ui";
import { RuleResults } from "@/widgets/rule-results";
import { StatusTimeline } from "@/widgets/status-timeline";
import { dateTimeFormat, numberFormat } from "@/shared/lib";

export function ApplicantApplicationView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.applicant-application");
  const locale = useLocale();
  const application = useApplication(applicationId);
  const evaluation = useLatestEvaluation(
    applicationId,
    locale,
    application.data?.status === "submitted" || application.data?.status === "in_review",
  );
  const sectors = useSectors();
  const documents = useDocuments(applicationId);
  const decided =
    application.data?.status === "approved" || application.data?.status === "rejected";
  const decision = useDecision(applicationId, decided);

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
  const date = dateTimeFormat(locale, { dateStyle: "long" });
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const day = (value: string | null) => (value ? date.format(new Date(value)) : "—");
  const sector = sectors.data?.find((item) => item.id === data.sector_id);
  const facts = [
    { label: t("facts.sector"), value: sector ? localizedName(sector, locale) : "—" },
    {
      label: t("facts.requested"),
      value: data.requested_amount === null ? "—" : money.format(data.requested_amount),
    },
    {
      label: t("facts.cost"),
      value: data.total_project_cost === null ? "—" : money.format(data.total_project_cost),
    },
    {
      label: t("facts.term"),
      value: data.investment_term_months === null ? "—" : String(data.investment_term_months),
    },
    { label: t("facts.submitted"), value: day(data.submitted_at) },
    { label: t("facts.due"), value: day(data.decision_due_at) },
  ];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Link
          href="/applicant"
          className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-fg-muted transition-colors duration-(--duration-fast) hover:text-fg-brand"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t("back")}
        </Link>
        <PageHeader
          title={`${data.number ?? t("draft")} · ${data.title ?? t("untitled")}`}
          meta={
            <UpdatedMark value={data.status}>
              <StatusBadge status={data.status} />
            </UpdatedMark>
          }
          description={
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
      </div>

      {decision.data ? <DecisionView decision={decision.data} /> : null}
      {data.status === "draft" ? null : <ApplicantInfoResponse application={data} />}

      <dl className="grid gap-px overflow-hidden rounded-xl border-2 border-line-card bg-line shadow-xs @min-[40rem]:grid-cols-3">
        {facts.map((fact) => (
          <div key={fact.label} className="flex flex-col-reverse gap-1 bg-surface p-4">
            <dt className="text-sm text-fg-muted">{fact.label}</dt>
            <dd className="text-lg font-semibold text-fg tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>

      {data.status === "draft" ? null : (
        <section
          aria-labelledby="documents-title"
          className="flex flex-col gap-4 rounded-xl border-2 border-line-card bg-surface p-6 shadow-xs"
        >
          <h2 id="documents-title" className="text-lg font-semibold text-fg">
            {t("documents")}
          </h2>
          {data.status === "info_requested" ? (
            <DocumentUploader applicationId={data.id} />
          ) : (
            <DocumentList documents={documents.data ?? []} />
          )}
        </section>
      )}

      <StatusTimeline applicationId={data.id} stage={data.current_stage ?? null} />

      {evaluation.data ? <RuleResults evaluation={evaluation.data} /> : null}

      {openStatuses.includes(data.status) ? <WithdrawApplication application={data} /> : null}
    </div>
  );
}
