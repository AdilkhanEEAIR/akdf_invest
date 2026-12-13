"use client";

import { motion } from "motion/react";
import { cn, duration, ease } from "@/shared/lib";

const toneColor = {
  pass: "bg-data-success",
  fail: "bg-data-danger",
  warning: "bg-highlight",
  not_applicable: "bg-line",
} as const;

interface ThresholdBarProps {
  ratio: number;
  tone: keyof typeof toneColor;
  animate: boolean;
}

export function ThresholdBar({ ratio, tone, animate }: ThresholdBarProps) {
  const value = Math.max(0.04, Math.min(ratio, 1));
  return (
    <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-sunken">
      <motion.div
        data-slot="threshold-bar"
        className={cn("h-full w-full origin-left rounded-full", toneColor[tone])}
        initial={{ scaleX: animate ? 0 : value }}
        animate={{ scaleX: value }}
        transition={{ duration: animate ? duration.slow : 0, ease: ease.out }}
      />
    </div>
  );
}
