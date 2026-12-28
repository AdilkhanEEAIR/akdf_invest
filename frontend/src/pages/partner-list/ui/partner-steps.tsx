"use client";

import { useTranslations } from "next-intl";
import { useRef, type CSSProperties } from "react";
import { useSeen } from "@/shared/lib";

const steps = ["send", "review", "publish"] as const;

type StepState = "plan" | "done" | "current" | "ahead";
type StepStyle = CSSProperties & { "--step": number };

function stateOf(index: number, sent: boolean): StepState {
  if (!sent) {
    return "plan";
  }
  if (index === 0) {
    return "done";
  }
  return index === 1 ? "current" : "ahead";
}

export function PartnerSteps({ sent }: { sent: boolean }) {
  const t = useTranslations("pages.partner-list");
  const ref = useRef<HTMLOListElement>(null);
  useSeen(ref, 0.4);

  return (
    <ol ref={ref} data-sent={sent} className="partner-steps mt-6 flex flex-col">
      {steps.map((step, index) => {
        const state = stateOf(index, sent);
        const style: StepStyle = { "--step": index };
        return (
          <li
            key={step}
            data-state={state}
            aria-current={state === "current" ? "step" : undefined}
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
              className="relative grid size-12 place-items-center rounded-full border border-fg-on-inverse/30 font-serif text-lg font-semibold tabular-nums"
            >
              {index + 1}
              <span className="partner-step-disc absolute -inset-px grid place-items-center rounded-full bg-highlight text-fg-on-highlight">
                {state === "done" ? (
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
              <p className="text-lg leading-7 font-semibold">{t(`steps.${step}.title`)}</p>
              <p className="text-sm leading-relaxed text-fg-on-inverse-muted">
                {t(state === "current" ? "stepNow" : `steps.${step}.hint`)}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
