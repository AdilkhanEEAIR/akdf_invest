"use client";

import { ApplicationWizard } from "@/features/application-wizard";
import { CompanyEditForm } from "@/features/company-edit";
import { DocumentChecklist } from "@/features/document-upload";
import { RuleResults } from "@/widgets/rule-results";

export function ApplicationEditView({ applicationId }: { applicationId: string }) {
  return (
    <ApplicationWizard
      applicationId={applicationId}
      companyStep={({ onDone, renderActions }) => (
        <CompanyEditForm mode="wizard" onSaved={onDone} renderActions={renderActions} />
      )}
      documentsStep={<DocumentChecklist applicationId={applicationId} editable />}
      renderRuleResults={(evaluation) => <RuleResults evaluation={evaluation} brief />}
    />
  );
}
