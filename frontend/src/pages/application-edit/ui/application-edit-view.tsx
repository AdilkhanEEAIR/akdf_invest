"use client";

import { ApplicationWizard } from "@/features/application-wizard";
import { CompanyEditForm } from "@/features/company-edit";

export function ApplicationEditView({ applicationId }: { applicationId: string }) {
  return (
    <ApplicationWizard
      applicationId={applicationId}
      companyStep={(onDone) => <CompanyEditForm mode="wizard" onSaved={onDone} />}
    />
  );
}
