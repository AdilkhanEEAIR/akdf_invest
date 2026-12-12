import type { WizardStep } from "@/entities/application";

export const activeSteps = [
  "company",
  "project",
  "finance",
  "review",
] as const satisfies readonly WizardStep[];

export type ActiveStep = (typeof activeSteps)[number];

export function toActiveStep(step: WizardStep): ActiveStep {
  return step === "documents" ? "review" : step;
}

export function stepIndex(step: WizardStep): number {
  return activeSteps.indexOf(toActiveStep(step));
}

export function nextStep(step: WizardStep): ActiveStep | null {
  return activeSteps[stepIndex(step) + 1] ?? null;
}

export function previousStep(step: WizardStep): ActiveStep | null {
  const index = stepIndex(step);
  return index > 0 ? (activeSteps[index - 1] ?? null) : null;
}
