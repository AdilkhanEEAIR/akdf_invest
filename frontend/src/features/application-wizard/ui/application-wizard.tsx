"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useApplication, type Application } from "@/entities/application";
import {
  Button,
  EmptyState,
  ErrorState,
  FormError,
  LoadingState,
  useErrorMessage,
} from "@/shared/ui";
import { nextStep, previousStep, toActiveStep } from "../model/steps";
import { useApplicationSave } from "../model/use-application-save";
import { FinanceStep } from "./finance-step";
import { ProjectStep } from "./project-step";
import { StepIndicator } from "./step-indicator";

interface ApplicationWizardProps {
  applicationId: string;
  companyStep: (onDone: () => void) => ReactNode;
}

export function ApplicationWizard({ applicationId, companyStep }: ApplicationWizardProps) {
  const t = useTranslations("features.application-wizard");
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
    return <EmptyState title={t("notDraftTitle")} description={t("notDraftDescription")} />;
  }
  return <WizardBody application={application.data} companyStep={companyStep} />;
}

interface WizardBodyProps {
  application: Application;
  companyStep: (onDone: () => void) => ReactNode;
}

function WizardBody({ application, companyStep }: WizardBodyProps) {
  const t = useTranslations("features.application-wizard");
  const errorMessage = useErrorMessage();
  const navigation = useApplicationSave(application);
  const step = toActiveStep(application.current_step);
  const next = nextStep(step);
  const previous = previousStep(step);

  return (
    <div className="flex flex-col gap-6">
      <StepIndicator
        current={application.current_step}
        disabled={navigation.isPending}
        onSelect={navigation.goTo}
      />
      <FormError message={navigation.error ? errorMessage(navigation.error) : undefined} />
      <section aria-labelledby="wizard-step-title" className="flex flex-col gap-4">
        <h2 id="wizard-step-title" className="text-xl font-semibold tracking-tight">
          {t(`steps.${step}`)}
        </h2>
        {step === "company"
          ? companyStep(() => {
              if (next) {
                navigation.goTo(next);
              }
            })
          : null}
        {step === "project" ? (
          <ProjectStep
            application={application}
            pending={navigation.isPending}
            onSubmit={navigation.save}
          />
        ) : null}
        {step === "finance" ? (
          <FinanceStep
            application={application}
            pending={navigation.isPending}
            onSubmit={navigation.save}
          />
        ) : null}
        {step === "review" ? (
          <p className="text-sm text-muted-foreground">{t("stepLater")}</p>
        ) : null}
      </section>
      {previous ? (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={navigation.isPending}
          onClick={() => {
            navigation.goTo(previous);
          }}
        >
          {t("back")}
        </Button>
      ) : null}
    </div>
  );
}
