"use client";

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
import { Button, ErrorState, LoadingState } from "@/shared/ui";
import { RuleResults } from "@/widgets/rule-results";
import { StatusTimeline } from "@/widgets/status-timeline";

export function ApplicantApplicationView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.applicant-application");
  const locale = useLocale();
  const application = useApplication(applicationId);
  const evaluation = useLatestEvaluation(applicationId, locale);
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
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long" });
  const money = new Intl.NumberFormat(locale, {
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
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            {data.number ?? t("draft")} · {data.title ?? t("untitled")}
          </h1>
          <StatusBadge status={data.status} />
        </div>
        {data.status === "draft" ? (
          <Button asChild className="self-start">
            <Link href={`/applicant/applications/${data.id}/edit`}>{t("continue")}</Link>
          </Button>
        ) : null}
        {data.status === "withdrawn" && data.withdrawal_reason ? (
          <p className="text-sm text-muted-foreground">
            {t("withdrawalReason", { reason: data.withdrawal_reason })}
          </p>
        ) : null}
      </header>

      {decision.data ? <DecisionView decision={decision.data} /> : null}
      {data.status === "draft" ? null : <ApplicantInfoResponse application={data} />}

      <dl className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-3">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className="font-medium">{fact.value}</dd>
          </div>
        ))}
      </dl>

      {data.status === "draft" ? null : (
        <section aria-labelledby="documents-title" className="flex flex-col gap-3">
          <h2 id="documents-title" className="text-lg font-semibold">
            {t("documents")}
          </h2>
          {data.status === "info_requested" ? (
            <DocumentUploader applicationId={data.id} />
          ) : (
            <DocumentList documents={documents.data ?? []} />
          )}
        </section>
      )}

      <StatusTimeline applicationId={data.id} />

      {evaluation.data ? <RuleResults evaluation={evaluation.data} /> : null}

      {openStatuses.includes(data.status) ? <WithdrawApplication application={data} /> : null}
    </div>
  );
}
