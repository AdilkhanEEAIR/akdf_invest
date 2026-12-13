"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib";

interface ToggleChipProps {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
  children: ReactNode;
  className?: string;
}

export function ToggleChip({ pressed, onPressedChange, children, className }: ToggleChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => {
        onPressedChange(!pressed);
      }}
      className={cn(
        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-[color,background-color,border-color,scale] duration-(--duration-fast) ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand active:scale-[0.97] motion-reduce:active:scale-100",
        pressed
          ? "border-line-brand bg-brand-soft text-fg-brand"
          : "border-line-field bg-surface text-fg hover:border-line-brand-soft hover:bg-brand-subtle",
        className,
      )}
    >
      {pressed ? <Check aria-hidden="true" className="size-4" /> : null}
      {children}
    </button>
  );
}
