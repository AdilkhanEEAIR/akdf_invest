"use client";

import { Check } from "lucide-react";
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
    <nav aria-label={t("stepsLabel")} className="flex w-full flex-col gap-3">
      <p className="text-sm font-medium text-fg-muted tabular-nums">
        {t("progress", { current: currentIndex + 1, total: activeSteps.length })}
      </p>
      <ol className="grid gap-x-3 gap-y-4 @min-[40rem]:grid-cols-5">
        {activeSteps.map((step, index) => {
          const label = `${String(index + 1)}. ${t(`steps.${step}`)}`;
          const state = index < currentIndex ? "done" : index === currentIndex ? "current" : "next";
          return (
            <li key={step} data-state={state} className="flex flex-col gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  "h-1.5 rounded-full transition-colors duration-(--duration-base) ease-out",
                  state === "done" && "bg-brand",
                  state === "current" && "bg-highlight",
                  state === "next" && "bg-sunken",
                )}
              />
              {state === "done" ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onSelect(step);
                  }}
                  className="inline-flex items-center gap-1.5 self-start rounded-sm text-left text-sm font-medium text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand disabled:opacity-60"
                >
                  {label}
                  <Check aria-hidden="true" className="size-4" />
                </button>
              ) : (
                <span
                  aria-current={state === "current" ? "step" : undefined}
                  className={cn(
                    "text-sm",
                    state === "current" ? "font-semibold text-fg" : "text-fg-muted",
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
