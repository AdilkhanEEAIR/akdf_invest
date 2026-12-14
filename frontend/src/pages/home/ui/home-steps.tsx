"use client";

import { useReducedMotionConfig } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { cn } from "@/shared/lib";
import { ApplicationStepArt, DecisionStepArt, DocumentsStepArt, RulesStepArt } from "@/shared/ui";

const steps: readonly {
  key: "application" | "rules" | "documents" | "decision";
  art: ComponentType<{ className?: string }>;
}[] = [
  { key: "application", art: ApplicationStepArt },
  { key: "rules", art: RulesStepArt },
  { key: "documents", art: DocumentsStepArt },
  { key: "decision", art: DecisionStepArt },
];

const TOTAL = steps.length;
const FORWARD_MS = 1600;
const REVEAL_MS = 1500;
const HOLD_MS = 3000;
const BACKWARD_MS = 160;
const REST_MS = 900;
const START_MS = 400;

export interface StepperState {
  level: number;
  rising: boolean;
  delay: number;
}

export function nextLevel(level: number, rising: boolean): StepperState {
  if (rising) {
    if (level < TOTAL) {
      const next = level + 1;
      return {
        level: next,
        rising: true,
        delay: next === TOTAL ? REVEAL_MS + HOLD_MS : FORWARD_MS,
      };
    }
    return { level: TOTAL - 1, rising: false, delay: BACKWARD_MS };
  }
  if (level > 0) {
    const next = level - 1;
    return { level: next, rising: false, delay: next === 0 ? REST_MS : BACKWARD_MS };
  }
  return { level: 1, rising: true, delay: FORWARD_MS };
}

function subscribe() {
  return () => undefined;
}

export function HomeSteps() {
  const t = useTranslations("pages.home");
  const still = useReducedMotionConfig() === true;
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [state, setState] = useState<StepperState>({ level: 0, rising: true, delay: START_MS });

  useEffect(() => {
    const element = frame.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        setVisible(entries[0]?.isIntersecting ?? false);
      },
      { threshold: 0.25 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (still || !visible) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setState(nextLevel(state.level, state.rising));
    }, state.delay);
    return () => {
      window.clearTimeout(timer);
    };
  }, [still, visible, state]);

  const animated = hydrated && !still;
  const level = animated ? state.level : TOTAL;
  const rising = !animated || state.rising;
  const fill = level <= 1 ? 0 : (level - 1) / (TOTAL - 1);

  return (
    <section id="how-it-works" aria-labelledby="how-it-works-title" className="scroll-mt-24">
      <p className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
        {t("howItWorksOverline")}
      </p>
      <h2
        id="how-it-works-title"
        className="mt-3 font-serif text-3xl font-semibold tracking-tight text-fg @min-[40rem]:text-4xl"
      >
        {t("stepsTitle")}
      </h2>
      <p className="mt-3 max-w-2xl text-lg text-fg-muted">{t("stepsLead")}</p>
      <div ref={frame} data-rising={rising || undefined} className="mt-10">
        <div aria-hidden="true" className="relative mb-6 hidden @min-[64rem]:block">
          <div
            className="absolute top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-sunken"
            style={{ left: "calc((100% - 3rem) / 8)", right: "calc((100% - 3rem) / 8)" }}
          >
            <div
              data-slot="steps-fill"
              className={cn(
                "h-full origin-left rounded-full bg-brand transition-transform",
                rising ? "duration-[800ms] ease-in-out" : "duration-150 ease-out",
              )}
              style={{ transform: `scaleX(${String(fill)})` }}
            />
          </div>
          <div className="relative grid grid-cols-4 gap-4">
            {steps.map((step, index) => {
              const lit = index < level;
              return (
                <div key={step.key} className="flex justify-center">
                  <span
                    data-lit={lit || undefined}
                    className={cn(
                      "grid size-10 place-items-center rounded-full border-2 text-sm font-semibold transition-[background-color,border-color,color,box-shadow]",
                      rising ? "duration-300 ease-out" : "duration-150 ease-out",
                      rising && lit && "delay-700",
                      lit
                        ? "border-line-brand bg-brand text-fg-on-brand shadow-[0_0_0_5px_var(--bg-accent-soft)]"
                        : "border-line bg-surface text-fg-muted",
                    )}
                  >
                    {index + 1}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <ol className="grid gap-4 @min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-4">
          {steps.map((step, index) => {
            const shown = index < level;
            const current = animated && rising && index === level - 1;
            const Art = step.art;
            return (
              <li
                key={step.key}
                data-shown={shown || undefined}
                className={cn(
                  "relative flex min-h-72 flex-col gap-5 overflow-hidden rounded-2xl border-2 bg-surface p-6 pb-20",
                  "transition-[opacity,translate,border-color,box-shadow]",
                  rising ? "duration-[600ms] ease-out" : "duration-150 ease-out",
                  rising && shown && "delay-[900ms]",
                  shown ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0",
                  current ? "border-line-brand shadow-md" : "border-line shadow-xs",
                )}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-6 bottom-5 font-serif text-6xl leading-none font-semibold text-brand-soft select-none"
                >
                  {index + 1}
                </span>
                <Art className="relative w-24" />
                <div className="relative flex flex-col gap-2">
                  <p className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
                    {t("stepLabel", { number: index + 1 })}
                  </p>
                  <h3 className="text-lg font-semibold text-fg">{t(`steps.${step.key}.title`)}</h3>
                  <p className="text-fg-muted">{t(`steps.${step.key}.description`)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
