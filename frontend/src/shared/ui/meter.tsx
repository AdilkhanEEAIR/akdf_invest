"use client";

import { useRef, type CSSProperties } from "react";
import { cn, useSeen } from "@/shared/lib";

const tones = {
  brand: "bg-brand",
  good: "bg-data-success",
  warning: "bg-highlight",
  bad: "bg-data-danger",
  muted: "bg-line-field",
} as const;

export type MeterTone = keyof typeof tones;

type MeterStyle = CSSProperties & { "--meter": string; "--meter-delay": string };

interface MeterProps {
  value: number;
  tone?: MeterTone;
  order?: number;
  labelledBy?: string;
  bounds?: { now: number; max: number };
  className?: string;
}

export function Meter({
  value,
  tone = "brand",
  order = 0,
  labelledBy,
  bounds,
  className,
}: MeterProps) {
  const ref = useRef<HTMLDivElement>(null);
  useSeen(ref);
  const share = Math.min(Math.max(value, 0), 1);
  const style: MeterStyle = {
    "--meter": `${String(Math.round(share * 1000) / 10)}%`,
    "--meter-delay": `${String(Math.min(order, 8) * 80)}ms`,
  };

  return (
    <div
      ref={ref}
      data-slot="meter"
      data-tone={tone}
      style={style}
      className={cn("meter h-1 w-full overflow-hidden rounded-full bg-sunken", className)}
      {...(labelledBy && bounds
        ? {
            role: "progressbar",
            "aria-labelledby": labelledBy,
            "aria-valuemin": 0,
            "aria-valuemax": bounds.max,
            "aria-valuenow": bounds.now,
          }
        : { "aria-hidden": true })}
    >
      <div className={cn("meter-fill h-full", tones[tone])} />
    </div>
  );
}
