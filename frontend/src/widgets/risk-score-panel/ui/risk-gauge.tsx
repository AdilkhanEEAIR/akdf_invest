"use client";

import { motion, useReducedMotionConfig } from "motion/react";
import type { RiskBand } from "@/entities/risk-score";
import { ease } from "@/shared/lib";

const bandColors: Record<RiskBand, string> = {
  low: "var(--data-success)",
  medium: "var(--bg-highlight)",
  high: "var(--data-danger)",
};

interface RiskGaugeProps {
  value: number;
  band: RiskBand;
  percent: string;
}

export function RiskGauge({ value, band, percent }: RiskGaugeProps) {
  const reduced = useReducedMotionConfig() === true;
  const share = Math.min(Math.max(value, 0), 1);

  return (
    <div className="relative size-40 shrink-0" data-band={band}>
      <svg viewBox="0 0 120 120" aria-hidden="true" className="size-full -rotate-90">
        <circle cx="60" cy="60" r="50" fill="none" stroke="var(--bg-sunken)" strokeWidth="12" />
        <motion.circle
          cx="60"
          cy="60"
          r="50"
          fill="none"
          stroke={bandColors[band]}
          strokeWidth="12"
          strokeLinecap="round"
          initial={reduced ? false : { pathLength: 0 }}
          animate={{ pathLength: share }}
          transition={{ duration: 0.9, ease: ease.out }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-3xl font-semibold text-fg tabular-nums">
        {percent}
      </span>
    </div>
  );
}
