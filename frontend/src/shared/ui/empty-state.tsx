import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { EmptyListArt } from "./illustration";

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  illustration?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  illustration = <EmptyListArt className="w-40" />,
  className,
}: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line px-6 py-8 text-center text-sm",
        className,
      )}
    >
      {illustration}
      <p className="text-base font-semibold text-fg">{title}</p>
      {description ? <p className="max-w-md text-fg-muted">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
