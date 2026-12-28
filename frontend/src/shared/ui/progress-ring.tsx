"use client";

import { motion, useReducedMotionConfig } from "motion/react";
import { cn, duration, ease } from "@/shared/lib";

interface ProgressRingProps {
  value: number;
  total: number;
  className?: string;
}

export function ProgressRing({ value, total, className }: ProgressRingProps) {
  const reduced = useReducedMotionConfig() === true;
  const share = total > 0 ? Math.min(value / total, 1) : 0;
  const done = total > 0 && value >= total;

  return (
    <span
      aria-hidden="true"
      data-slot="progress-ring"
      className={cn("relative grid size-14 shrink-0 place-items-center", className)}
    >
      <svg viewBox="0 0 56 56" className="absolute inset-0 size-full -rotate-90">
        <circle cx="28" cy="28" r="24" fill="none" stroke="var(--bg-sunken)" strokeWidth="6" />
        <motion.circle
          cx="28"
          cy="28"
          r="24"
          fill="none"
          stroke={done ? "var(--data-success)" : "var(--bg-accent)"}
          strokeWidth="6"
          strokeLinecap="round"
          strokeOpacity={share === 0 ? 0 : 1}
          initial={reduced ? false : { pathLength: 0 }}
          animate={{ pathLength: share }}
          transition={{ duration: duration.slow, ease: ease.out }}
        />
      </svg>
      <span className="text-sm font-semibold text-fg tabular-nums">
        {value}/{total}
      </span>
    </span>
  );
}
