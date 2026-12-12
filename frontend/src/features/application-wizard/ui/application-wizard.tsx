"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useApplication, type Application } from "@/entities/application";
import type { EvaluationResult } from "@/entities/rule-evaluation";
import { isApiError } from "@/shared/api";
import { Button, ErrorState, FormError, LoadingState, useErrorMessage } from "@/shared/ui";
import { nextStep, previousStep } from "../model/steps";
import { useApplicationSave } from "../model/use-application-save";
import { FinanceStep } from "./finance-step";
import { ProjectStep } from "./project-step";
import { ReviewStep } from "./review-step";
import { SaveStatusIndicator } from "./save-status";
import { SubmittedNotice } from "./submitted-notice";
import { StepIndicator } from "./step-indicator";

interface ApplicationWizardProps {
  applicationId: string;
  companyStep: (onDone: () => void) => ReactNode;
  documentsStep: ReactNode;
  renderRuleResults: (evaluation: EvaluationResult) => ReactNode;
}

export function ApplicationWizard({
  applicationId,
  companyStep,
  documentsStep,
  renderRuleResults,
}: ApplicationWizardProps) {
  const application = useApplication(applicationId);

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
  if (application.data.status !== "draft") {
    return <SubmittedNotice application={application.data} />;
  }
  return (
    <WizardBody
      application={application.data}
      companyStep={companyStep}
      documentsStep={documentsStep}
      renderRuleResults={renderRuleResults}
    />
  );
}

interface WizardBodyProps {
  application: Application;
  companyStep: (onDone: () => void) => ReactNode;
  documentsStep: ReactNode;
  renderRuleResults: (evaluation: EvaluationResult) => ReactNode;
}

function WizardBody({
  application,
  companyStep,
  documentsStep,
  renderRuleResults,
}: WizardBodyProps) {
  const t = useTranslations("features.application-wizard");
  const errorMessage = useErrorMessage();
  const { saver, goTo, status, error } = useApplicationSave(application);
  const step = application.current_step;
  const next = nextStep(step);
  const previous = previousStep(step);
  const conflict = isApiError(error) && error.code === "application.version_conflict";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <StepIndicator
          current={application.current_step}
          disabled={saver.isPending}
          onSelect={goTo}
        />
        <SaveStatusIndicator status={status} />
      </div>
      {conflict ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 p-3 text-sm"
        >
          <span>{errorMessage(error)}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              window.location.reload();
            }}
          >
            {t("reload")}
          </Button>
        </div>
      ) : (
        <FormError message={error ? errorMessage(error) : undefined} />
      )}
      <section aria-labelledby="wizard-step-title" className="flex flex-col gap-4">
        <h2 id="wizard-step-title" className="text-xl font-semibold tracking-tight">
          {t(`steps.${step}`)}
        </h2>
        {step === "company"
          ? companyStep(() => {
              if (next) {
                goTo(next);
              }
            })
          : null}
        {step === "project" ? <ProjectStep application={application} saver={saver} /> : null}
        {step === "finance" ? <FinanceStep application={application} saver={saver} /> : null}
        {step === "documents" ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">{t("documentsLead")}</p>
            {documentsStep}
            <Button
              type="button"
              className="self-start"
              disabled={saver.isPending}
              onClick={() => {
                goTo("review");
              }}
            >
              {t("documentsNext")}
            </Button>
          </div>
        ) : null}
        {step === "review" ? (
          <ReviewStep
            application={application}
            onEdit={goTo}
            renderRuleResults={renderRuleResults}
          />
        ) : null}
      </section>
      {previous ? (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={saver.isPending}
          onClick={() => {
            goTo(previous);
          }}
        >
          {t("back")}
        </Button>
      ) : null}
    </div>
  );
}
