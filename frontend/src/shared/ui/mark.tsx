import type { ReactNode } from "react";
import { cn } from "@/shared/lib";

const tones = {
  good: "bg-success-soft text-fg-success",
  warning: "bg-warning-soft text-fg-warning",
  bad: "bg-danger-soft text-fg-danger",
  info: "bg-info-soft text-fg-info",
  none: "bg-sunken text-fg-muted",
} as const;

export type MarkTone = keyof typeof tones;

export function Mark({ tone = "none", children }: { tone?: MarkTone; children: ReactNode }) {
  return (
    <span
      data-tone={tone}
      className={cn(
        "inline-flex w-fit shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}
