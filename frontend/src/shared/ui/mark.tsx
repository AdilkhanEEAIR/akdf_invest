import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { StateGlyph, type GlyphState, type GlyphTone } from "./state-glyph";

export type MarkTone = GlyphTone;

const states: Record<MarkTone, GlyphState> = {
  good: "done",
  warning: "attention",
  bad: "failed",
  info: 0.5,
  none: 0,
};

interface MarkProps {
  tone?: MarkTone;
  state?: GlyphState | undefined;
  inverse?: boolean;
  status?: string;
  className?: string;
  children: ReactNode;
}

export function Mark({
  tone = "none",
  state,
  inverse = false,
  status,
  className,
  children,
}: MarkProps) {
  return (
    <span
      data-tone={tone}
      data-status={status}
      className={cn(
        "inline-flex w-fit items-center align-middle gap-1.5 text-sm leading-5 font-medium",
        inverse ? "text-fg-on-inverse" : "text-fg",
        className,
      )}
    >
      <StateGlyph tone={tone} state={state ?? states[tone]} inverse={inverse} />
      {children}
    </span>
  );
}
