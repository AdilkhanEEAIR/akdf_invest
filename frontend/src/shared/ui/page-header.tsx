import type { ReactNode } from "react";
import { cn } from "@/shared/lib";

interface PageHeaderProps {
  title: ReactNode;
  overline?: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  overline,
  description,
  meta,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-2", className)}
    >
      <div className="flex min-w-0 flex-col gap-2">
        {overline ? (
          <p className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
            {overline}
          </p>
        ) : null}
        <h1 className="text-3xl font-semibold tracking-tight text-balance text-fg">{title}</h1>
        {description ? <p className="max-w-2xl text-fg-muted">{description}</p> : null}
        {meta ? <div className="flex flex-wrap items-center gap-2">{meta}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
    </header>
  );
}
