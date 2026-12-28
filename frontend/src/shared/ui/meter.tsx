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

type MeterStyle = CSSProperties & {
  "--meter": string;
  "--meter-delay": string;
  "--meter-time"?: string;
  "--meter-mark"?: string;
};

interface MeterProps {
  value: number;
  tone?: MeterTone;
  order?: number;
  label?: string;
  labelledBy?: string;
  bounds?: { now: number; max: number };
  mark?: number | null;
  timeMs?: number;
  busy?: boolean;
  vertical?: boolean;
  delayMs?: number;
  className?: string;
}

function percent(share: number): string {
  return `${String(Math.round(Math.min(Math.max(share, 0), 1) * 1000) / 10)}%`;
}

export function Meter({
  value,
  tone = "brand",
  order = 0,
  label,
  labelledBy,
  bounds,
  mark,
  timeMs,
  busy = false,
  vertical = false,
  delayMs,
  className,
}: MeterProps) {
  const ref = useRef<HTMLDivElement>(null);
  useSeen(ref);
  const style: MeterStyle = {
    "--meter": value > 0 ? `max(${percent(value)}, 0.625rem)` : "0%",
    "--meter-delay": `${String(delayMs ?? Math.min(order, 8) * 90)}ms`,
    ...(timeMs === undefined ? {} : { "--meter-time": `${String(timeMs)}ms` }),
    ...(mark ? { "--meter-mark": percent(mark) } : {}),
  };

  return (
    <div
      ref={ref}
      data-slot="meter"
      data-tone={tone}
      data-busy={busy || undefined}
      data-vertical={vertical || undefined}
      style={style}
      className={cn("meter", className)}
      {...(bounds && (label ?? labelledBy)
        ? {
            role: "progressbar",
            "aria-label": label,
            "aria-labelledby": labelledBy,
            "aria-valuemin": 0,
            "aria-valuemax": bounds.max,
            "aria-valuenow": bounds.now,
          }
        : { "aria-hidden": true })}
    >
      <div className={cn("meter-fill", tones[tone])} />
      {mark ? <span className="meter-mark" /> : null}
    </div>
  );
}
