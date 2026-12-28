"use client";

import { useRef, type CSSProperties } from "react";
import { cn, useSeen } from "@/shared/lib";

export type PathStepState = "plan" | "done" | "current" | "ahead";

export interface PathStep {
  key: string;
  title: string;
  hint: string;
  state: PathStepState;
}

type StepStyle = CSSProperties & { "--step": number };

export function pathStates(count: number, reached: number | null): PathStepState[] {
  return Array.from({ length: count }, (_, index) => {
    if (reached === null) {
      return "plan";
    }
    if (index < reached) {
      return "done";
    }
    return index === reached ? "current" : "ahead";
  });
}

interface PathStepsProps {
  steps: readonly PathStep[];
  label?: string;
  className?: string;
}

export function PathSteps({ steps, label, className }: PathStepsProps) {
  const ref = useRef<HTMLOListElement>(null);
  useSeen(ref, 0.4);
  const moving = steps.some((step) => step.state !== "plan");

  return (
    <ol
      ref={ref}
      aria-label={label}
      data-sent={moving}
      className={cn("partner-steps flex flex-col", className)}
    >
      {steps.map((step, index) => {
        const style: StepStyle = { "--step": index };
        return (
          <li
            key={step.key}
            data-state={step.state}
            aria-current={step.state === "current" ? "step" : undefined}
            style={style}
            className="partner-step relative grid grid-cols-[3rem_minmax(0,1fr)] gap-x-5 pb-10 last:pb-0"
          >
            {index < steps.length - 1 ? (
              <span
                aria-hidden="true"
                className="absolute top-12 bottom-0 left-6 w-px bg-fg-on-inverse/20"
              >
                <span className="partner-step-line absolute inset-y-0 -left-px w-[3px] rounded-full bg-highlight" />
              </span>
            ) : null}
            <span
              aria-hidden="true"
              className="relative grid size-12 place-items-center rounded-full border border-fg-on-inverse/30 font-serif text-lg font-semibold"
            >
              {index + 1}
              <span className="partner-step-disc absolute -inset-px grid place-items-center rounded-full bg-highlight text-fg-on-highlight">
                {step.state === "done" ? (
                  <svg viewBox="0 0 14 14" fill="none" className="size-6">
                    <path
                      d="M3.5 7.3 6 9.7l4.7-5.2"
                      stroke="currentColor"
                      strokeWidth="1.25"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="glyph-sign"
                    />
                  </svg>
                ) : (
                  index + 1
                )}
              </span>
            </span>
            <div className="partner-step-text flex flex-col gap-1 pt-2.5">
              <p className="text-lg leading-7 font-semibold">{step.title}</p>
              <p className="text-sm leading-relaxed text-fg-on-inverse-muted">{step.hint}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
