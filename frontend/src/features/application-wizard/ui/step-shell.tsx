"use client";

import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { createContext, useContext, type ReactNode } from "react";
import type { WizardStep } from "@/entities/application";
import { cn, duration, ease } from "@/shared/lib";

export const StepEntrance = createContext(false);
export const WIZARD_ASIDE_ID = "wizard-aside";
const ASIDE_TITLE_ID = "wizard-aside-title";

interface StepShellProps {
  step: WizardStep;
  aside?: ReactNode;
  children: ReactNode;
}

export function StepShell({ step, aside, children }: StepShellProps) {
  const t = useTranslations("features.application-wizard");
  const entering = useContext(StepEntrance);

  return (
    <>
      <motion.section
        aria-labelledby="wizard-step-title"
        className={cn(
          "flex min-w-0 flex-col gap-6 rounded-xl border-2 border-line-card bg-surface p-5 shadow-xs @min-[40rem]:p-6",
          aside ? null : "@min-[64rem]:col-span-2",
        )}
        initial={entering ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ duration: duration.base, ease: ease.out }}
      >
        <h2 id="wizard-step-title" className="text-xl font-semibold text-fg">
          {t(`steps.${step}`)}
        </h2>
        {children}
      </motion.section>
      {aside ? (
        <section
          id={WIZARD_ASIDE_ID}
          aria-labelledby={ASIDE_TITLE_ID}
          className="scroll-mt-24 self-start rounded-2xl border border-line bg-surface p-4 @min-[64rem]:sticky @min-[64rem]:top-24"
        >
          {aside}
        </section>
      ) : null}
    </>
  );
}

export function AsideTitle({ children }: { children: ReactNode }) {
  return (
    <h2 id={ASIDE_TITLE_ID} className="text-lg font-semibold text-fg">
      {children}
    </h2>
  );
}
