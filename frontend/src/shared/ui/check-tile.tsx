"use client";

import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { StateGlyph } from "./state-glyph";

interface CheckTileProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  className?: string;
  children: ReactNode;
}

export function CheckTile({ checked, onCheckedChange, className, children }: CheckTileProps) {
  return (
    <label
      className={cn(
        "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 bg-surface px-4 py-2.5 text-sm font-medium text-fg shadow-tile transition-[translate,box-shadow,border-color] duration-(--duration-fast) ease-out hover:border-line-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-line-brand active:translate-y-0.5 active:shadow-none motion-reduce:active:translate-y-0",
        checked ? "border-line-brand" : "border-line",
        className,
      )}
    >
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={(event) => {
          onCheckedChange(event.target.checked);
        }}
      />
      <StateGlyph tone={checked ? "info" : "none"} state={checked ? "done" : 0} />
      <span className="min-w-0 break-words">{children}</span>
    </label>
  );
}
