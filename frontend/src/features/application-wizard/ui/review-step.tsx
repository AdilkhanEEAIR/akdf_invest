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
import { useMyOrganization } from "@/entities/organization";
import { localizedName, useRegions, useSectors } from "@/entities/reference";
import { precheckRequest, type EvaluationResult } from "@/entities/rule-evaluation";
import { isApiError } from "@/shared/api";
import { Button, FormError, LoadingState, useErrorMessage } from "@/shared/ui";
import { fundSharePercent } from "../model/finance-schema";
import { precheckPayload, stepsWithProblems } from "../model/review";
import type { ActiveStep } from "../model/steps";
import { dateTimeFormat, numberFormat } from "@/shared/lib";

interface ReviewStepProps {
  application: Application;
  onEdit: (step: ActiveStep) => void;
  renderRuleResults: (evaluation: EvaluationResult) => ReactNode;
}

interface Row {
  label: string;
  value: string;
}

export function ReviewStep({ application, onEdit, renderRuleResults }: ReviewStepProps) {
  const t = useTranslations("features.application-wizard");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const organization = useMyOrganization();
  const sectors = useSectors();
  const regions = useRegions();
  const [consent, setConsent] = useState(false);

  const payload = organization.data
    ? precheckPayload(application, organization.data.country_code)
    : null;
  const preview = useQuery({
    queryKey: ["precheck", application.id, application.version, locale],
    queryFn: () => (payload ? precheckRequest(payload, locale) : Promise.resolve(null)),
    enabled: payload !== null,
  });
  const submission = useMutation({
    mutationFn: () => submitApplication(application.id, consent),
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
  const share = fundSharePercent(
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

  const problems = isApiError(submission.error)
    ? stepsWithProblems(submission.error.details.map((detail) => detail.field))
    : [];
  const consentMissing =
    isApiError(submission.error) &&
    submission.error.details.some((detail) => detail.field === "consent_accepted");

  return (
    <div className="flex flex-col gap-6">
      {sections.map((section) => (
        <section key={section.step} className="rounded-lg border p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="font-semibold">{t(`steps.${section.step}`)}</h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onEdit(section.step);
              }}
            >
              {t("review.edit")}
            </Button>
          </div>
          <dl className="grid gap-2 text-sm @min-[40rem]:grid-cols-2">
            {section.rows.map((row) => (
              <div key={row.label}>
                <dt className="text-fg-muted">{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}

      <section className="flex flex-col gap-3">
        <p className="text-sm text-fg-muted">{t("review.previewHint")}</p>
        {payload === null ? <p className="text-sm">{t("review.previewMissing")}</p> : null}
        {preview.isPending && payload !== null ? <LoadingState rows={3} /> : null}
        {preview.data ? (
          <>
            {renderRuleResults(preview.data)}
            {preview.data.overall === "eligible" ? null : (
              <p className="rounded-md border border-highlight/60 bg-warning-soft p-3 text-sm text-fg-warning">
                {t("review.previewWarning")}
              </p>
            )}
          </>
        ) : null}
      </section>

      <FormError message={submission.error ? errorMessage(submission.error) : undefined} />
      {problems.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {problems.map((step) => (
            <Button
              key={step}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onEdit(step);
              }}
            >
              {t("review.fixStep", { step: t(`steps.${step}`) })}
            </Button>
          ))}
        </div>
      ) : null}
      <label className="flex items-start gap-3 rounded-lg border p-4 text-sm">
        <input
          type="checkbox"
          className="mt-1 size-4"
          checked={consent}
          aria-invalid={consentMissing}
          onChange={(event) => {
            setConsent(event.target.checked);
          }}
        />
        {t("review.consent")}
      </label>
      <Button
        type="button"
        className="self-start"
        disabled={submission.isPending}
        onClick={() => {
          submission.mutate();
        }}
      >
        {submission.isPending ? t("review.submitting") : t("review.submit")}
      </Button>
    </div>
  );
}
