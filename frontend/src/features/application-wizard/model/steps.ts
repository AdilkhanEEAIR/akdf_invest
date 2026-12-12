import { wizardSteps, type WizardStep } from "@/entities/application";

export const activeSteps = wizardSteps;

export type ActiveStep = WizardStep;

export function stepIndex(step: WizardStep): number {
  return activeSteps.indexOf(step);
}

export function nextStep(step: WizardStep): ActiveStep | null {
  return activeSteps[stepIndex(step) + 1] ?? null;
}

export function previousStep(step: WizardStep): ActiveStep | null {
  const index = stepIndex(step);
  return index > 0 ? (activeSteps[index - 1] ?? null) : null;
}
