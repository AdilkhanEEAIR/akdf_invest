"use client";

import { useLocale } from "next-intl";
import { isDocumentKind } from "@/entities/document";
import { useFundConditions } from "@/entities/fund-profile";
import { ApplicationWizard } from "@/features/application-wizard";
import { CompanyEditForm } from "@/features/company-edit";
import { DocumentUploader } from "@/features/document-upload";
import { RuleResults } from "@/widgets/rule-results";

export function ApplicationEditView({ applicationId }: { applicationId: string }) {
  const locale = useLocale();
  const conditions = useFundConditions(locale);
  const required = (conditions.data?.required_document_kinds ?? []).filter(isDocumentKind);

  return (
    <ApplicationWizard
      applicationId={applicationId}
      companyStep={(onDone) => <CompanyEditForm mode="wizard" onSaved={onDone} />}
      documentsStep={<DocumentUploader applicationId={applicationId} requiredKinds={required} />}
      renderRuleResults={(evaluation) => <RuleResults evaluation={evaluation} />}
    />
  );
}
