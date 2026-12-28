"use client";

import { useLocale } from "next-intl";
import { cn, dateTimeFormat } from "@/shared/lib";

const tones = {
  brand: "bg-brand text-fg-on-brand",
  late: "bg-danger-strong text-fg-on-brand",
  calm: "bg-sunken text-fg-muted",
} as const;

export type DayLeafTone = keyof typeof tones;

interface DayLeafProps {
  date: Date;
  tone?: DayLeafTone;
  timeZone?: string;
  className?: string;
}

export function DayLeaf({ date, tone = "brand", timeZone, className }: DayLeafProps) {
  const locale = useLocale();
  const zone = timeZone ? { timeZone } : {};
  const month = dateTimeFormat(locale, { month: "short", ...zone }).format(date);
  const day = dateTimeFormat(locale, { day: "numeric", ...zone }).format(date);

  return (
    <span
      aria-hidden="true"
      data-slot="day-leaf"
      data-tone={tone}
      className={cn(
        "flex w-13 shrink-0 flex-col self-start overflow-hidden rounded-xl border border-line bg-surface text-center shadow-xs",
        className,
      )}
    >
      <span
        className={cn(
          "px-1 py-0.5 text-[0.6875rem] leading-4 font-semibold uppercase",
          tones[tone],
        )}
      >
        {month.replace(".", "")}
      </span>
      <span className="py-1.5 text-xl leading-6 font-semibold text-fg tabular-nums">{day}</span>
    </span>
  );
}
