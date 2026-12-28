"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Button } from "@/shared/ui";
import { WIZARD_ASIDE_ID } from "./step-shell";

export const primaryActionClass = "flex-1 @min-[48rem]:flex-none";

interface StepActionsProps {
  onBack?: (() => void) | undefined;
  disabled?: boolean;
  summary?: string | undefined;
  children: ReactNode;
}

export function StepActions({ onBack, disabled = false, summary, children }: StepActionsProps) {
  const t = useTranslations("features.application-wizard");

  return (
    <div
      data-bottom-bar
      className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2 border-t border-line bg-surface px-4 py-3 @min-[48rem]:sticky @min-[48rem]:inset-x-auto @min-[48rem]:bottom-4 @min-[48rem]:z-10 @min-[48rem]:rounded-xl @min-[48rem]:border @min-[48rem]:px-6 @min-[48rem]:py-4 @min-[48rem]:shadow-slab-lift"
    >
      {summary ? (
        <a
          href={`#${WIZARD_ASIDE_ID}`}
          className="self-start rounded text-sm font-medium text-fg-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand @min-[72rem]:hidden"
        >
          {summary}
        </a>
      ) : null}
      <div className="flex gap-2 @min-[48rem]:justify-between">
        {onBack ? (
          <Button type="button" variant="outline" disabled={disabled} onClick={onBack}>
            {t("back")}
          </Button>
        ) : null}
        {children}
      </div>
    </div>
  );
}
