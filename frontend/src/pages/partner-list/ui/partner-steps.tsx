"use client";

import { useTranslations } from "next-intl";
import { pathStates, PathSteps } from "@/shared/ui";

const steps = ["send", "review", "publish"] as const;

export function PartnerSteps({ sent }: { sent: boolean }) {
  const t = useTranslations("pages.partner-list");
  const states = pathStates(steps.length, sent ? 1 : null);

  return (
    <PathSteps
      className="mt-6"
      steps={steps.map((step, index) => {
        const state = states[index] ?? "plan";
        return {
          key: step,
          state,
          title: t(`steps.${step}.title`),
          hint: t(state === "current" ? "stepNow" : `steps.${step}.hint`),
        };
      })}
    />
  );
}
