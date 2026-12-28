"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { useApplication, type Application } from "@/entities/application";
import type { EvaluationResult } from "@/entities/rule-evaluation";
import { isApiError } from "@/shared/api";
import { cn } from "@/shared/lib";
import {
  Breadcrumbs,
  Button,
  ErrorState,
  FormError,
  LoadingState,
  PageHeader,
  surfaceClass,
  useErrorMessage,
} from "@/shared/ui";
import { nextStep, previousStep } from "../model/steps";
import { useApplicationSave, type WizardSaver } from "../model/use-application-save";
import { DocumentsProgress, useRequiredDocuments } from "./documents-progress";
import { FinanceStep } from "./finance-step";
import { NextNeeds } from "./next-needs";
import { ProjectStep } from "./project-step";
import { ReviewStep } from "./review-step";
import { SaveStatusIndicator } from "./save-status";
import { StepActions, primaryActionClass } from "./step-actions";
import { StepIndicator } from "./step-indicator";
import { StepEntrance, StepShell } from "./step-shell";
import { SubmittedNotice } from "./submitted-notice";

export interface CompanyStepContext {
  onDone: () => void;
  renderActions: (submit: ReactNode) => ReactNode;
}

export type WizardArea = "applicant" | "analyst";

interface ApplicationWizardProps {
  area?: WizardArea;
  applicationId: string;
  companyStep: (context: CompanyStepContext) => ReactNode;
  documentsStep: ReactNode;
  renderRuleResults: (evaluation: EvaluationResult) => ReactNode;
}

const listPaths = { applicant: "/applicant", analyst: "/analyst/applications" } as const;

interface WizardHeaderProps {
  area: WizardArea;
  title: string;
  crumb: string;
  status?: ReactNode;
}

function WizardHeader({ area, title, crumb, status }: WizardHeaderProps) {
  const t = useTranslations("features.application-wizard.header");

  return (
    <PageHeader
      breadcrumbs={
        <Breadcrumbs
          items={[{ label: t(area === "analyst" ? "backStaff" : "back"), href: listPaths[area] }]}
          current={crumb}
        />
      }
      title={title}
      actions={status}
    />
  );
}

export function ApplicationWizard({
  area = "applicant",
  applicationId,
  companyStep,
  documentsStep,
  renderRuleResults,
}: ApplicationWizardProps) {
  const t = useTranslations("features.application-wizard.header");
  const application = useApplication(applicationId);

  if (application.isPending) {
    return (
      <>
        <WizardHeader area={area} title={t("loading")} crumb={t("draft")} />
        <LoadingState rows={6} />
      </>
    );
  }
  if (application.isError) {
    return (
      <>
        <WizardHeader area={area} title={t("loading")} crumb={t("draft")} />
        <ErrorState
          error={application.error}
          onRetry={() => {
            void application.refetch();
          }}
        />
      </>
    );
  }
  const named = application.data.title?.trim();
  const title = named === undefined || named === "" ? t("untitled") : named;
  if (application.data.status !== "draft") {
    return (
      <>
        <WizardHeader area={area} title={title} crumb={application.data.number ?? t("draft")} />
        <SubmittedNotice application={application.data} area={area} />
      </>
    );
  }
  return (
    <WizardBody
      area={area}
      application={application.data}
      title={title}
      companyStep={companyStep}
      documentsStep={documentsStep}
      renderRuleResults={renderRuleResults}
    />
  );
}

interface WizardBodyProps extends Omit<ApplicationWizardProps, "applicationId" | "area"> {
  area: WizardArea;
  application: Application;
  title: string;
}

function WizardBody({
  area,
  application,
  title,
  companyStep,
  documentsStep,
  renderRuleResults,
}: WizardBodyProps) {
  const t = useTranslations("features.application-wizard");
  const errorMessage = useErrorMessage();
  const { saver, goTo, retry, status, error } = useApplicationSave(application);
  const step = application.current_step;
  const next = nextStep(step);
  const previous = previousStep(step);
  const [firstStep] = useState(step);
  const [moved, setMoved] = useState(false);
  if (!moved && step !== firstStep) {
    setMoved(true);
  }
  const back = previous
    ? () => {
        goTo(previous);
      }
    : undefined;
  const conflict = isApiError(error) && error.code === "application.version_conflict";
  const lost = isApiError(error) && (error.status === 0 || error.status >= 500);

  return (
    <>
      <WizardHeader
        area={area}
        title={title}
        crumb={t("header.draft")}
        status={<SaveStatusIndicator status={status} />}
      />
      {error && (conflict || lost) ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-strong bg-surface p-4 text-sm text-fg-danger shadow-tile"
        >
          <span>{errorMessage(error)}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              if (conflict) {
                window.location.reload();
              } else {
                retry();
              }
            }}
          >
            {t(conflict ? "reload" : "retry")}
          </Button>
        </div>
      ) : (
        <FormError message={error ? errorMessage(error) : undefined} />
      )}
      <StepEntrance value={moved}>
        <div className="grid gap-6 @min-[72rem]:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="min-w-0 @min-[72rem]:col-span-2">
            <StepIndicator current={step} disabled={saver.isPending} onSelect={goTo} />
          </div>
          {step === "company" ? (
            <StepShell
              key="company"
              step="company"
              aside={<NextNeeds applicationId={application.id} step="company" />}
            >
              {companyStep({
                onDone: () => {
                  if (next) {
                    goTo(next);
                  }
                },
                renderActions: (submit) => <StepActions>{submit}</StepActions>,
              })}
            </StepShell>
          ) : null}
          {step === "project" ? (
            <StepShell
              key="project"
              step="project"
              aside={<NextNeeds applicationId={application.id} step="project" />}
            >
              <ProjectStep application={application} saver={saver} onBack={back} />
            </StepShell>
          ) : null}
          {step === "finance" ? (
            <FinanceStep application={application} saver={saver} onBack={back} />
          ) : null}
          {step === "documents" ? (
            <StepShell
              key="documents"
              step="documents"
              aside={<DocumentsProgress applicationId={application.id} />}
            >
              <DocumentsStep
                applicationId={application.id}
                saver={saver}
                onBack={back}
                onNext={() => {
                  goTo("review");
                }}
              >
                {documentsStep}
              </DocumentsStep>
            </StepShell>
          ) : null}
          {step === "review" ? (
            <StepShell key="review" step="review">
              <ReviewStep
                area={area}
                application={application}
                onEdit={goTo}
                onBack={back}
                renderRuleResults={renderRuleResults}
              />
            </StepShell>
          ) : null}
        </div>
      </StepEntrance>
    </>
  );
}

interface DocumentsStepProps {
  applicationId: string;
  saver: WizardSaver;
  onBack: (() => void) | undefined;
  onNext: () => void;
  children: ReactNode;
}

function DocumentsStep({ applicationId, saver, onBack, onNext, children }: DocumentsStepProps) {
  const t = useTranslations("features.application-wizard");
  const files = useRequiredDocuments(applicationId);

  const locale = useLocale();
  const missing = files?.missing ?? [];

  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-[60rem] text-fg-muted">{t("documentsLead")}</p>
      <div className={cn(surfaceClass, "p-5 @min-[40rem]:p-6")}>{children}</div>
      {missing.length > 0 ? (
        <p id="documents-missing" className="text-sm font-medium text-fg-warning">
          {t("files.needed", {
            names: new Intl.ListFormat(locale, { type: "conjunction" }).format(
              missing.map((item) => `«${item.requirement.name}»`),
            ),
          })}
        </p>
      ) : null}
      <StepActions
        onBack={onBack}
        disabled={saver.isPending}
        summary={
          files
            ? t("files.summary", {
                uploaded: files.required.length - missing.length,
                required: files.required.length,
              })
            : undefined
        }
      >
        <Button
          type="button"
          className={primaryActionClass}
          disabled={saver.isPending || missing.length > 0}
          aria-describedby={missing.length > 0 ? "documents-missing" : undefined}
          onClick={onNext}
        >
          {t("documentsNext")}
          <ArrowRight aria-hidden="true" />
        </Button>
      </StepActions>
    </div>
  );
}
