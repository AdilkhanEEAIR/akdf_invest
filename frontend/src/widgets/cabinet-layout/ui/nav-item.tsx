import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { Tooltip } from "@/shared/ui";
import type { NavMode } from "../model/nav-mode";

export const labelClass: Record<NavMode, string> = {
  auto: "sr-only @min-[80rem]:not-sr-only",
  wide: "",
  narrow: "sr-only",
};

export function navItemClass(active: boolean) {
  return cn(
    "relative flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors duration-(--duration-fast) ease-out focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fg-highlight",
    active
      ? "bg-surface text-fg-brand"
      : "text-fg-on-inverse-muted hover:bg-fg-on-inverse/10 hover:text-fg-on-inverse",
  );
}

export function NavTooltip({
  mode,
  label,
  children,
}: {
  mode: NavMode;
  label: string;
  children: ReactNode;
}) {
  if (mode === "wide") {
    return children;
  }
  return (
    <Tooltip
      content={label}
      side="right"
      className={mode === "auto" ? "@min-[80rem]:hidden" : undefined}
    >
      {children}
    </Tooltip>
  );
}
