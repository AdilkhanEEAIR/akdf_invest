"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { WizardStep } from "@/entities/application";
import { cn } from "@/shared/lib";
import { MiniStepper, Stepper, surfaceClass, type StepperState } from "@/shared/ui";
import { activeSteps, stepIndex, type ActiveStep } from "../model/steps";

interface StepIndicatorProps {
  current: WizardStep;
  disabled: boolean;
  onSelect: (step: ActiveStep) => void;
}

export function StepIndicator({ current, disabled, onSelect }: StepIndicatorProps) {
  const t = useTranslations("features.application-wizard");
  const listId = useId();
  const [openAt, setOpenAt] = useState<WizardStep | null>(null);
  const open = openAt === current;
  const currentIndex = stepIndex(current);
  const states = activeSteps.map((_, index): StepperState => {
    if (index === currentIndex) {
      return "current";
    }
    return index < currentIndex ? "done" : "ahead";
  });

  return (
    <nav
      aria-label={t("stepsLabel")}
      className={cn(
        surfaceClass,
        "flex flex-col gap-5 p-4 @min-[48rem]:px-7 @min-[48rem]:pt-6 @min-[48rem]:pb-5",
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          setOpenAt(open ? null : current);
        }}
        className="flex flex-col gap-3 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand @min-[48rem]:hidden"
      >
        <span className="flex items-center justify-between gap-3 font-semibold text-fg">
          {t("progress", {
            current: currentIndex + 1,
            total: activeSteps.length,
            name: t(`steps.${current}`),
          })}
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-5 shrink-0 text-fg-muted transition-transform duration-(--duration-fast)",
              open && "rotate-180",
            )}
          />
        </span>
        <MiniStepper states={states} />
      </button>
      <div id={listId} className={cn("@min-[48rem]:block", open ? "block" : "hidden")}>
        <Stepper
          items={activeSteps.map((step, index) => {
            const state = states[index] ?? "ahead";
            const name = t(`steps.${step}`);
            return {
              key: step,
              state,
              name:
                state === "done" ? (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      onSelect(step);
                    }}
                    className="rounded text-left font-medium text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) after:absolute after:inset-0 after:rounded-lg hover:decoration-current focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-line-brand disabled:opacity-60"
                  >
                    {name}
                  </button>
                ) : (
                  name
                ),
            };
          })}
        />
      </div>
    </nav>
  );
}
