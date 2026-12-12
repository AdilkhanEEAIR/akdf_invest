"use client";

import { useTranslations } from "next-intl";
import type { WizardStep } from "@/entities/application";
import { cn } from "@/shared/lib";
import { activeSteps, stepIndex, type ActiveStep } from "../model/steps";

interface StepIndicatorProps {
  current: WizardStep;
  disabled: boolean;
  onSelect: (step: ActiveStep) => void;
}

export function StepIndicator({ current, disabled, onSelect }: StepIndicatorProps) {
  const t = useTranslations("features.application-wizard");
  const currentIndex = stepIndex(current);

  return (
    <nav aria-label={t("stepsLabel")}>
      <p className="mb-2 text-sm text-muted-foreground">
        {t("progress", { current: currentIndex + 1, total: activeSteps.length })}
      </p>
      <ol className="grid gap-2 sm:grid-cols-4">
        {activeSteps.map((step, index) => {
          const label = `${String(index + 1)}. ${t(`steps.${step}`)}`;
          const state = index < currentIndex ? "done" : index === currentIndex ? "current" : "next";
          return (
            <li key={step}>
              {state === "done" ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onSelect(step);
                  }}
                  className="w-full rounded-md border border-primary/40 px-3 py-2 text-left text-sm text-primary hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  {label}
                </button>
              ) : (
                <span
                  aria-current={state === "current" ? "step" : undefined}
                  className={cn(
                    "block rounded-md border px-3 py-2 text-sm",
                    state === "current"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
