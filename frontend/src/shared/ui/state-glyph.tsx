import { cn } from "@/shared/lib";

const tones = {
  good: "text-data-success",
  warning: "text-highlight",
  bad: "text-data-danger",
  info: "text-brand",
  none: "text-line-field",
} as const;

export type GlyphTone = keyof typeof tones;
export type GlyphState = number | "done" | "failed" | "attention";

const signs = {
  done: "M4.4 7.2 6.2 9 9.7 5.2",
  failed: "M5 5l4 4M9 5l-4 4",
  attention: "M7 4v3.4M7 9.8v.1",
} as const;

interface StateGlyphProps {
  tone: GlyphTone;
  state: GlyphState;
  inverse?: boolean;
  className?: string;
}

export function StateGlyph({ tone, state, inverse = false, className }: StateGlyphProps) {
  return (
    <svg
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
      data-slot="state-glyph"
      className={cn("size-3.5 shrink-0", inverse ? "text-fg-on-inverse" : tones[tone], className)}
    >
      {typeof state === "number" ? (
        <>
          <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.5" />
          {state > 0 ? (
            <circle
              cx="7"
              cy="7"
              r="1.75"
              stroke="currentColor"
              strokeWidth="3.5"
              pathLength="100"
              strokeDasharray={`${String(state * 100)} 100`}
              className="glyph-sector"
            />
          ) : null}
        </>
      ) : (
        <>
          <circle cx="7" cy="7" r="6.75" fill="currentColor" />
          <path
            d={signs[state]}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={cn(
              "glyph-sign",
              inverse
                ? "stroke-inverse"
                : tone === "warning"
                  ? "stroke-fg-on-highlight"
                  : "stroke-surface",
            )}
          />
        </>
      )}
    </svg>
  );
}
