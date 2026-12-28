"use client";

import { useLocale } from "next-intl";
import { cn, dateTimeFormat } from "@/shared/lib";

const tones = {
  brand: "text-fg",
  late: "text-fg-danger",
  calm: "text-fg-muted",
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
      className={cn("flex w-11 shrink-0 flex-col self-start", tones[tone], className)}
    >
      <span className="font-serif text-3xl leading-8 font-semibold tabular-nums">{day}</span>
      <span className="text-sm leading-5 text-fg-muted">{month.replace(".", "")}</span>
    </span>
  );
}
