import type { ReactNode } from "react";
import { cn } from "@/shared/lib";

export const sheetFormClass = "flex min-h-full flex-1 flex-col gap-5";

export function SheetActions({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        "sticky -bottom-5 z-10 -mx-5 mt-auto -mb-5 flex flex-col gap-3 border-t border-line bg-surface px-5 py-4 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6",
        className,
      )}
    >
      {children}
    </div>
  );
}
