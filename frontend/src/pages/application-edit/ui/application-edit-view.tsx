"use client";

import { ApplicationWizard } from "@/features/application-wizard";
import { CompanyEditForm } from "@/features/company-edit";
import { DocumentChecklist } from "@/features/document-upload";
import { RuleResults } from "@/widgets/rule-results";

interface ApplicationEditViewProps {
  applicationId: string;
  area: "applicant" | "analyst";
}

export function ApplicationEditView({ applicationId, area }: ApplicationEditViewProps) {
  return (
    <ApplicationWizard
      area={area}
      applicationId={applicationId}
      companyStep={({ onDone, renderActions }) => (
        <CompanyEditForm
          applicationId={area === "analyst" ? applicationId : undefined}
          mode="wizard"
          onSaved={onDone}
          renderActions={renderActions}
        />
      )}
      documentsStep={<DocumentChecklist applicationId={applicationId} editable />}
      renderRuleResults={(evaluation) => <RuleResults evaluation={evaluation} brief />}
    />
  );
}
