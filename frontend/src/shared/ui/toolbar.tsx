import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { surfaceClass } from "./surface";

interface ToolbarProps {
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Toolbar({ action, className, children }: ToolbarProps) {
  return (
    <div
      className={cn(
        surfaceClass,
        "flex flex-wrap items-end justify-between gap-4 p-4 @min-[40rem]:px-5",
        className,
      )}
    >
      <div role="search" className="flex min-w-0 flex-1 flex-wrap items-end gap-4">
        {children}
      </div>
      {action}
    </div>
  );
}

interface ToolbarFieldProps {
  id: string;
  label: string;
  className?: string;
  children: ReactNode;
}

export function ToolbarField({ id, label, className, children }: ToolbarFieldProps) {
  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-1.5 @min-[40rem]:w-56", className)}>
      <label htmlFor={id} className="text-sm font-medium text-fg-muted">
        {label}
      </label>
      {children}
    </div>
  );
}
