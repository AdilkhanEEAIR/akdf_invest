import type { ReactNode } from "react";
import { cn } from "@/shared/lib";

interface PageHeaderProps {
  title: ReactNode;
  breadcrumbs?: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  titleId?: string;
  className?: string;
}

export function PageHeader({
  title,
  breadcrumbs,
  description,
  meta,
  actions,
  titleId,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn("flex flex-col gap-2", className)}>
      {breadcrumbs}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1
            id={titleId}
            className="font-serif text-2xl leading-8 font-semibold text-balance break-words text-fg @min-[40rem]:text-[1.75rem] @min-[40rem]:leading-9"
          >
            {title}
          </h1>
          {description ? <p className="max-w-2xl text-fg-muted">{description}</p> : null}
          {meta ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-fg-muted">
              {meta}
            </div>
          ) : null}
        </div>
        {actions ? (
          <div className="flex w-full flex-wrap items-center gap-2 @min-[40rem]:w-auto">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}
