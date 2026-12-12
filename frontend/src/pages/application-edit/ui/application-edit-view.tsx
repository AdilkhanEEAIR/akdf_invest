"use client";

import { ApplicationWizard } from "@/features/application-wizard";
import { CompanyEditForm } from "@/features/company-edit";
import { DocumentUploader } from "@/features/document-upload";
import { RuleResults } from "@/widgets/rule-results";

export function ApplicationEditView({ applicationId }: { applicationId: string }) {
  return (
    <ApplicationWizard
      applicationId={applicationId}
      companyStep={(onDone) => <CompanyEditForm mode="wizard" onSaved={onDone} />}
      documentsStep={<DocumentUploader applicationId={applicationId} />}
      renderRuleResults={(evaluation) => <RuleResults evaluation={evaluation} />}
    />
  );
}
