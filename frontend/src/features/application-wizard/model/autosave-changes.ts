import { z } from "zod";
import {
  prohibitedFlagNames,
  type Application,
  type EditableField,
  type ProhibitedFlagName,
} from "@/entities/application";
import type { StepChanges } from "./use-application-save";

export function settle<T>(type: z.ZodType<T>, value: unknown): T | null | undefined {
  if (value === undefined || value === "" || (typeof value === "number" && Number.isNaN(value))) {
    return null;
  }
  const parsed = type.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function draftText(max: number) {
  return z.string().trim().min(1).max(max);
}

export function put<K extends EditableField>(
  changes: Partial<Pick<Application, EditableField>>,
  application: Application,
  key: K,
  next: Application[K] | undefined,
): void {
  if (next !== undefined && next !== application[key]) {
    changes[key] = next;
  }
}

export function putFlags(
  changes: StepChanges,
  application: Application,
  answers: Partial<Record<ProhibitedFlagName, string>>,
): void {
  if (!prohibitedFlagNames.every((name) => answers[name] === "yes" || answers[name] === "no")) {
    return;
  }
  const flags = {
    defense_dual_use: answers.defense_dual_use === "yes",
    gambling: answers.gambling === "yes",
    forced_or_child_labor: answers.forced_or_child_labor === "yes",
    political_parties: answers.political_parties === "yes",
  };
  const current = application.prohibited_flags ?? {};
  if (prohibitedFlagNames.some((name) => current[name] !== flags[name])) {
    changes.prohibited_flags = flags;
  }
}
