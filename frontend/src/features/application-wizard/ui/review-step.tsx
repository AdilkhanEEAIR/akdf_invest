"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import {
  applicationKeys,
  prohibitedFlagNames,
  submitApplication,
  type Application,
} from "@/entities/application";
import { useDocumentItems } from "@/entities/document";
import { useCompany } from "@/entities/organization";
import { localizedName, useRegions, useSectors } from "@/entities/reference";
import { precheckRequest, type EvaluationResult } from "@/entities/rule-evaluation";
import { isApiError } from "@/shared/api";
import { Button, FormError, LoadingState, useErrorMessage } from "@/shared/ui";
import { sharePercent } from "../model/finance-schema";
import { ownershipReady, requiredDocuments, unfinishedSteps } from "../model/readiness";
import { precheckPayload, stepsWithProblems } from "../model/review";
import type { ActiveStep } from "../model/steps";
import { dateTimeFormat, numberFormat } from "@/shared/lib";
import { StepActions, primaryActionClass } from "./step-actions";

interface ReviewStepProps {
  area?: "applicant" | "analyst";
  application: Application;
  onEdit: (step: ActiveStep) => void;
  onBack?: (() => void) | undefined;
  renderRuleResults: (evaluation: EvaluationResult) => ReactNode;
}

interface Row {
  label: string;
  value: string;
}

export function ReviewStep({
  area = "applicant",
  application,
  onEdit,
  onBack,
  renderRuleResults,
}: ReviewStepProps) {
  const t = useTranslations("features.application-wizard");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const organization = useCompany(area === "analyst" ? application.id : null);
  const sectors = useSectors();
  const regions = useRegions();
  const documents = useDocumentItems(application.id);
  const [consent, setConsent] = useState(false);
  const onPaper = application.source === "walk_in";
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  const payload = organization.data
    ? precheckPayload(application, organization.data.country_code)
    : null;
  const preview = useQuery({
    queryKey: ["precheck", application.id, application.version, locale],
    queryFn: () => (payload ? precheckRequest(payload, locale) : Promise.resolve(null)),
    enabled: payload !== null,
  });
  const submission = useMutation({
    mutationFn: () => submitApplication(application.id, consent || onPaper),
    onSuccess: (updated) => {
      queryClient.setQueryData(applicationKeys.detail(updated.id), updated);
    },
  });

  if (organization.isPending || sectors.isPending || regions.isPending) {
    return <LoadingState rows={6} />;
  }

  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const number = numberFormat(locale);
  const dateFormat = dateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const day = (value: string | null) =>
    value === null ? empty : dateFormat.format(new Date(`${value}T00:00:00Z`));
  const empty = t("review.empty");
  const show = (value: string | number | null) =>
    value === null || value === ""
      ? empty
      : typeof value === "number"
        ? number.format(value)
        : value;
  const amount = (value: number | null) => (value === null ? empty : money.format(value));
  const nameOf = (
    items: { id: string; name_ru: string; name_ky: string; name_en: string }[] | undefined,
    id: string | null,
  ) => {
    const item = items?.find((candidate) => candidate.id === id);
    return item ? localizedName(item, locale) : empty;
  };
  const flags = application.prohibited_flags;
  const marked = prohibitedFlagNames.filter((name) => flags?.[name]);
  const share = sharePercent(
    application.requested_amount ?? Number.NaN,
    application.total_project_cost ?? Number.NaN,
  );

  const sections: { step: ActiveStep; rows: Row[] }[] = [
    {
      step: "company",
      rows: [
        {
          label: t("review.company.legal_name"),
          value: show(organization.data?.legal_name ?? null),
        },
        { label: t("review.company.inn"), value: show(organization.data?.inn ?? null) },
        {
          label: t("review.company.region"),
          value: nameOf(regions.data, organization.data?.region_id ?? null),
        },
      ],
    },
    {
      step: "project",
      rows: [
        { label: t("project.fields.title"), value: show(application.title) },
        {
          label: t("project.fields.sector_id"),
          value: nameOf(sectors.data, application.sector_id),
        },
        {
          label: t("project.fields.project_region_id"),
          value: nameOf(regions.data, application.project_region_id),
        },
        { label: t("project.fields.new_jobs_count"), value: show(application.new_jobs_count) },
        {
          label: t("project.fields.planned_start_date"),
          value: day(application.planned_start_date),
        },
        {
          label: t("project.fields.implementation_months"),
          value: show(application.implementation_months),
        },
        {
          label: t("review.prohibited"),
          value:
            flags === null
              ? empty
              : marked.length === 0
                ? t("review.prohibitedNone")
                : marked.map((name) => t(`project.prohibited.${name}`)).join("; "),
        },
      ],
    },
    {
      step: "finance",
      rows: [
        {
          label: t("finance.fields.financing_type"),
          value: application.financing_type
            ? t(`finance.financingTypes.${application.financing_type}`)
            : empty,
        },
        {
          label: t("finance.fields.total_project_cost"),
          value: amount(application.total_project_cost),
        },
        {
          label: t("finance.fields.requested_amount"),
          value: amount(application.requested_amount),
        },
        { label: t("finance.share"), value: share === null ? empty : `${number.format(share)}%` },
        {
          label: t("finance.fields.own_contribution"),
          value: amount(application.own_contribution),
        },
        { label: t("finance.fields.other_financing"), value: amount(application.other_financing) },
        {
          label: t("finance.fields.investment_term_months"),
          value: show(application.investment_term_months),
        },
        {
          label: t("finance.fields.exit_strategy"),
          value: application.exit_strategy
            ? t(`finance.exitStrategies.${application.exit_strategy}`)
            : empty,
        },
      ],
    },
  ];

  const files = documents.data ? requiredDocuments(documents.data.items) : null;
  const otherFiles =
    documents.data?.items.filter(
      (item) => item.requirement.required_for !== "submission" && item.versions.length > 0,
    ).length ?? 0;
  if (files) {
    sections.push({
      step: "documents",
      rows: [
        ...files.required.map((item) => ({
          label: item.requirement.name,
          value: item.versions[0]?.original_filename ?? t("review.notUploaded"),
        })),
        ...(otherFiles > 0
          ? [{ label: t("review.otherFiles"), value: number.format(otherFiles) }]
          : []),
      ],
    });
  }

  const refused = isApiError(submission.error)
    ? stepsWithProblems(submission.error.details.map((detail) => detail.field))
    : [];
  const unfinished = unfinishedSteps(application, today);
  const missingFiles = files?.missing ?? [];
  const paperReady = !missingFiles.some((item) => item.requirement.code === "paper_consent");
  const companyReady = organization.data ? ownershipReady(organization.data) : true;
  const blocked = unfinished.length > 0 || missingFiles.length > 0 || !companyReady;
  const problems: { step: ActiveStep; text: string }[] = (["project", "finance"] as const)
    .filter((step) => unfinished.includes(step) || refused.includes(step))
    .map((step) => ({ step, text: t("review.missingFields", { step: t(`steps.${step}`) }) }));
  if (!companyReady || refused.includes("company")) {
    problems.unshift({ step: "company", text: t("review.missingOwners") });
  }
  if (missingFiles.length > 0) {
    problems.push({
      step: "documents",
      text: t("review.missingFiles", {
        names: new Intl.ListFormat(locale, { type: "conjunction" }).format(
          missingFiles.map((item) => `«${item.requirement.name}»`),
        ),
      }),
    });
  } else if (refused.includes("documents")) {
    problems.push({ step: "documents", text: t("review.missingDocuments") });
  }
  const consentMissing =
    isApiError(submission.error) &&
    submission.error.details.some((detail) => detail.field === "consent_accepted");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col">
        {sections.map((section) => (
          <section
            key={section.step}
            aria-labelledby={`review-${section.step}`}
            className="flex flex-col gap-3 border-t border-line py-5 first:border-t-0 first:pt-0"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 id={`review-${section.step}`} className="font-semibold text-fg">
                {t(`steps.${section.step}`)}
              </h3>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={t("review.editStep", { step: t(`steps.${section.step}`) })}
                onClick={() => {
                  onEdit(section.step);
                }}
              >
                {t("review.edit")}
              </Button>
            </div>
            <dl className="grid gap-x-6 gap-y-2 text-sm @min-[40rem]:grid-cols-2">
              {section.rows.map((row) => (
                <div key={row.label} className="min-w-0">
                  <dt className="text-fg-muted">{row.label}</dt>
                  <dd className="break-words text-fg">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>

      <section className="flex flex-col gap-3 border-t border-line pt-5">
        {payload === null ? <p className="text-sm text-fg">{t("review.previewMissing")}</p> : null}
        {preview.isPending && payload !== null ? <LoadingState rows={3} /> : null}
        {preview.data ? (
          <>
            {renderRuleResults(preview.data)}
            {preview.data.overall === "eligible" ? null : (
              <p className="rounded-lg bg-warning-soft p-3 text-sm text-fg-warning">
                {t("review.previewWarning")}
              </p>
            )}
          </>
        ) : null}
        <p className="text-xs text-fg-muted">{t("review.previewHint")}</p>
      </section>

      <FormError message={submission.error ? errorMessage(submission.error) : undefined} />
      {problems.length > 0 ? (
        <div id="review-missing" className="flex flex-col gap-2 rounded-xl bg-warning-soft p-4">
          <p className="font-semibold text-fg">{t("review.missingTitle")}</p>
          <ul className="flex flex-col gap-1 text-sm text-fg">
            {problems.map((problem) => (
              <li
                key={problem.step}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
              >
                <span className="min-w-0 break-words">{problem.text}</span>
                <Button
                  type="button"
                  variant="link"
                  className="h-auto px-0 py-1"
                  aria-label={t("review.fixStep", { step: t(`steps.${problem.step}`) })}
                  onClick={() => {
                    onEdit(problem.step);
                  }}
                >
                  {t("review.fix")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {onPaper ? (
        <p className="text-sm text-fg">
          {t(paperReady ? "review.paperConsent" : "review.paperConsentMissing")}
        </p>
      ) : (
        <label className="flex items-start gap-3 text-sm text-fg">
          <input
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-(--bg-accent)"
            checked={consent}
            aria-invalid={consentMissing}
            onChange={(event) => {
              setConsent(event.target.checked);
            }}
          />
          {t("review.consent")}
        </label>
      )}
      <StepActions onBack={onBack} disabled={submission.isPending}>
        <Button
          type="button"
          className={primaryActionClass}
          disabled={submission.isPending || blocked}
          aria-describedby={blocked ? "review-missing" : undefined}
          onClick={() => {
            submission.mutate();
          }}
        >
          {submission.isPending ? t("review.submitting") : t("review.submit")}
        </Button>
      </StepActions>
    </div>
  );
}
