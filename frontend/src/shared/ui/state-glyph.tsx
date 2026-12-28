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

const shapes = {
  circle: "M10 .5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Z",
  triangle:
    "M7.75 1.95a2.6 2.6 0 0 1 4.5 0l7.1 12.3a2.6 2.6 0 0 1-2.25 3.9H2.9a2.6 2.6 0 0 1-2.25-3.9Z",
  octagon:
    "M7.1.75h5.8c.55 0 1.05.2 1.45.6l4.3 4.3c.4.4.6.9.6 1.45v5.8c0 .55-.2 1.05-.6 1.45l-4.3 4.3c-.4.4-.9.6-1.45.6H7.1c-.55 0-1.05-.2-1.45-.6l-4.3-4.3c-.4-.4-.6-.9-.6-1.45V7.1c0-.55.2-1.05.6-1.45l4.3-4.3c.4-.4.9-.6 1.45-.6Z",
} as const;

const signs = {
  done: "M5.8 10.4 8.7 13.3 14.3 7",
  failed: "M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4",
  triangle: "M10 6.7v4.2M10 14.4v.1",
  octagon: "M10 5.4v5.4M10 14.4v.1",
} as const;

function shapeOf(state: Exclude<GlyphState, number>, tone: GlyphTone) {
  if (state !== "attention") {
    return { shape: shapes.circle, sign: signs[state] };
  }
  const kind = tone === "bad" ? "octagon" : "triangle";
  return { shape: shapes[kind], sign: signs[kind] };
}

interface StateGlyphProps {
  tone: GlyphTone;
  state: GlyphState;
  inverse?: boolean;
  className?: string;
}

export function StateGlyph({ tone, state, inverse = false, className }: StateGlyphProps) {
  const solid = typeof state === "number" ? null : shapeOf(state, tone);
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      data-slot="state-glyph"
      className={cn("size-5 shrink-0", inverse ? "text-fg-on-inverse" : tones[tone], className)}
    >
      {solid ? (
        <>
          <path d={solid.shape} fill="currentColor" />
          <path
            d={solid.sign}
            strokeWidth="2.4"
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
      ) : (
        <>
          <circle cx="10" cy="10" r="8.5" stroke="currentColor" strokeWidth="2.25" />
          {typeof state === "number" && state > 0 ? (
            <circle
              cx="10"
              cy="10"
              r="2.75"
              stroke="currentColor"
              strokeWidth="5.5"
              pathLength="100"
              strokeDasharray={`${String(state * 100)} 100`}
              className="glyph-sector"
            />
          ) : null}
        </>
      )}
    </svg>
  );
}
