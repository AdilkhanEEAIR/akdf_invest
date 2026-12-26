import type { Application } from "@/entities/application";
import type { PrecheckPayload } from "@/entities/rule-evaluation";
import type { ActiveStep } from "./steps";

const PROJECT_FIELDS = new Set([
  "title",
  "sector_id",
  "project_region_id",
  "description",
  "goals",
  "new_jobs_count",
  "planned_start_date",
  "implementation_months",
  "prohibited_flags",
]);

export function precheckPayload(
  application: Application,
  countryCode: string,
): PrecheckPayload | null {
  const {
    sector_id: sector,
    financing_type: financing,
    total_project_cost: total,
    own_contribution: own,
    requested_amount: requested,
    investment_term_months: term,
    prohibited_flags: flags,
  } = application;
  if (
    !sector ||
    !financing ||
    total === null ||
    own === null ||
    requested === null ||
    term === null
  ) {
    return null;
  }
  return {
    country_code: countryCode,
    sector_id: sector,
    financing_type: financing,
    total_project_cost: total,
    own_contribution: own,
    requested_amount: requested,
    investment_term_months: term,
    has_prohibited_activity: Object.values(flags ?? {}).some(Boolean),
  };
}

export function stepsWithProblems(fields: readonly string[]): ActiveStep[] {
  const steps = new Set<ActiveStep>();
  for (const field of fields) {
    if (field === "consent_accepted") {
      continue;
    }
    if (field === "founders" || field === "managers") {
      steps.add("company");
      continue;
    }
    if (field.startsWith("documents.")) {
      steps.add("documents");
      continue;
    }
    steps.add(PROJECT_FIELDS.has(field) ? "project" : "finance");
  }
  return (["company", "project", "finance", "documents"] as const).filter((step) =>
    steps.has(step),
  );
}
