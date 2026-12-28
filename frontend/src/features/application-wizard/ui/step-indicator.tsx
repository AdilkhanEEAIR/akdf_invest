"use client";

import { Check, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import type { WizardStep } from "@/entities/application";
import { cn } from "@/shared/lib";
import { Meter } from "@/shared/ui";
import { activeSteps, stepIndex, type ActiveStep } from "../model/steps";

interface StepIndicatorProps {
  current: WizardStep;
  disabled: boolean;
  onSelect: (step: ActiveStep) => void;
}

const markers = {
  done: "bg-success-soft text-fg-success",
  current: "bg-brand text-fg-on-brand",
  next: "border border-line text-fg-muted",
} as const;

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand";

export function StepIndicator({ current, disabled, onSelect }: StepIndicatorProps) {
  const t = useTranslations("features.application-wizard");
  const listId = useId();
  const [openAt, setOpenAt] = useState<WizardStep | null>(null);
  const open = openAt === current;
  const currentIndex = stepIndex(current);

  return (
    <nav aria-label={t("stepsLabel")} className="flex flex-col gap-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          setOpenAt(open ? null : current);
        }}
        className={cn("flex flex-col gap-2 rounded-lg text-left @min-[80rem]:hidden", focusRing)}
      >
        <span className="flex items-center justify-between gap-3 text-sm font-medium text-fg">
          {t("progress", {
            current: currentIndex + 1,
            total: activeSteps.length,
            name: t(`steps.${current}`),
          })}
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0 text-fg-muted transition-transform duration-(--duration-fast)",
              open && "rotate-180",
            )}
          />
        </span>
        <span aria-hidden="true" className="flex gap-1.5">
          {activeSteps.map((step, index) => (
            <span
              key={step}
              data-segment={index <= currentIndex ? "reached" : "ahead"}
              className="flex-1"
            >
              <Meter value={index <= currentIndex ? 1 : 0} order={index} />
            </span>
          ))}
        </span>
      </button>
      <ol
        id={listId}
        className={cn("flex-col gap-0.5 @min-[80rem]:flex", open ? "flex" : "hidden")}
      >
        {activeSteps.map((step, index) => {
          const state = index < currentIndex ? "done" : index === currentIndex ? "current" : "next";
          const marker = (
            <span
              aria-hidden="true"
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                markers[state],
              )}
            >
              {state === "done" ? <Check className="size-3.5" /> : index + 1}
            </span>
          );
          return (
            <li key={step} data-state={state}>
              {state === "done" ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onSelect(step);
                  }}
                  className={cn(
                    "flex min-h-9 w-full items-center gap-2.5 rounded-lg text-left text-sm text-fg underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:text-fg-brand hover:decoration-current disabled:opacity-60",
                    focusRing,
                  )}
                >
                  {marker}
                  {t(`steps.${step}`)}
                </button>
              ) : (
                <span
                  aria-current={state === "current" ? "step" : undefined}
                  className={cn(
                    "flex min-h-9 items-center gap-2.5 text-sm",
                    state === "current" ? "font-semibold text-fg" : "text-fg-muted",
                  )}
                >
                  {marker}
                  {t(`steps.${step}`)}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
