"use client";

import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { createContext, useContext, type ReactNode } from "react";
import type { WizardStep } from "@/entities/application";
import { cn, duration, ease } from "@/shared/lib";
import { surfaceClass } from "@/shared/ui";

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
        className={cn("flex min-w-0 flex-col gap-5", aside ? null : "@min-[72rem]:col-span-2")}
        initial={entering ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ duration: duration.base, ease: ease.out }}
      >
        <h2 id="wizard-step-title" className="font-serif text-2xl leading-8 font-semibold text-fg">
          {t(`steps.${step}`)}
        </h2>
        {children}
      </motion.section>
      {aside ? (
        <section
          id={WIZARD_ASIDE_ID}
          aria-labelledby={ASIDE_TITLE_ID}
          className={cn(
            surfaceClass,
            "scroll-mt-24 self-start p-5 @min-[72rem]:sticky @min-[72rem]:top-24 @min-[72rem]:mt-13",
          )}
        >
          {aside}
        </section>
      ) : null}
    </>
  );
}

export function AsideTitle({ children }: { children: ReactNode }) {
  return (
    <h2 id={ASIDE_TITLE_ID} className="font-serif text-xl leading-7 font-semibold text-fg">
      {children}
    </h2>
  );
}
