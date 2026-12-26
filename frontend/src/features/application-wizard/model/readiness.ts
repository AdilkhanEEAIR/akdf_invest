import type { Application } from "@/entities/application";
import type { DocumentItem } from "@/entities/document";
import type { Ownership } from "@/entities/organization";
import { createFinanceSchema, toFinanceDefaults } from "./finance-schema";
import { createProjectSchema, toProjectDefaults } from "./project-schema";

export interface RequiredDocuments {
  required: DocumentItem[];
  missing: DocumentItem[];
}

export function requiredDocuments(items: readonly DocumentItem[]): RequiredDocuments {
  const required = items.filter((item) => item.requirement.required_for === "submission");
  return { required, missing: required.filter((item) => item.versions.length === 0) };
}

export function ownershipReady({ founders, managers }: Ownership): boolean {
  const total = founders.reduce((sum, item) => sum + Math.round(item.share_percent * 100), 0);
  return total === 10_000 && managers.length > 0;
}

export function unfinishedSteps(
  application: Application,
  today: string,
): ("project" | "finance")[] {
  const silent = () => "";
  const steps: ("project" | "finance")[] = [];
  if (!createProjectSchema(silent, today).safeParse(toProjectDefaults(application)).success) {
    steps.push("project");
  }
  if (!createFinanceSchema(silent).safeParse(toFinanceDefaults(application)).success) {
    steps.push("finance");
  }
  return steps;
}
