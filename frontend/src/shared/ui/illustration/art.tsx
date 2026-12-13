import type { ReactNode } from "react";
import { cn } from "@/shared/lib";

export const INK = "var(--text-accent)";
export const SOFT = "var(--data-accent-muted)";
export const ROUTE = "var(--bg-highlight)";
export const PAPER = "var(--bg-surface)";

interface ArtProps {
  width: number;
  height: number;
  title?: string | undefined;
  className?: string | undefined;
  children: ReactNode;
}

export function Art({ width, height, title, className, children }: ArtProps) {
  return (
    <svg
      data-illustration=""
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      width={width}
      height={height}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      className={cn("h-auto max-w-full shrink-0", className)}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export function Ground({ from, to, y }: { from: number; to: number; y: number }) {
  const middle = (from + to) / 2;
  return (
    <>
      <path d={`M${String(from)} ${String(y)}H${String(to)}`} stroke={SOFT} strokeWidth={1.5} />
      <path
        d={`M${String(from + 8)} ${String(y + 6)}h18M${String(middle - 10)} ${String(y + 6)}h26M${String(to - 22)} ${String(y + 6)}h12`}
        stroke={SOFT}
        strokeWidth={1.2}
      />
    </>
  );
}
