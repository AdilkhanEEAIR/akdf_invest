import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { darkSlabClass } from "./surface";

interface RecordHeaderProps {
  title: ReactNode;
  breadcrumbs?: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  figures?: readonly { key: string; label: string; value: ReactNode }[];
  figuresLabel?: string;
  children?: ReactNode;
}

export function RecordHeader({
  title,
  breadcrumbs,
  description,
  meta,
  actions,
  figures = [],
  figuresLabel,
  children,
}: RecordHeaderProps) {
  return (
    <header className="flex flex-col gap-3">
      {breadcrumbs}
      <div className={darkSlabClass}>
        <div className="flex flex-col gap-4 p-5 @min-[40rem]:p-7">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
            <div className="flex min-w-0 flex-1 basis-72 flex-col gap-2">
              <h1 className="font-serif text-2xl leading-8 font-semibold text-balance break-words @min-[40rem]:text-[2rem] @min-[40rem]:leading-10">
                {title}
              </h1>
              {description ? (
                <p className="max-w-2xl text-fg-on-inverse-muted">{description}</p>
              ) : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
          {meta ? (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-fg-on-inverse-muted">
              {meta}
            </div>
          ) : null}
          {children}
        </div>
        {figures.length > 0 ? (
          <dl
            aria-label={figuresLabel}
            className="grid grid-cols-2 gap-px overflow-hidden rounded-b-[0.8125rem] border-t border-fg-on-inverse/15 bg-fg-on-inverse/15 @min-[48rem]:auto-cols-fr @min-[48rem]:grid-flow-col @min-[48rem]:grid-cols-none"
          >
            {figures.map(({ key, label, value }, index) => (
              <div
                key={key}
                className={cn(
                  "flex min-w-0 flex-col-reverse justify-end gap-0.5 bg-inverse px-4 py-4 @min-[30rem]:px-5 @min-[48rem]:first:pl-7",
                  index === 0 && figures.length % 2 === 1 && "col-span-2 @min-[48rem]:col-span-1",
                )}
              >
                <dt className="text-sm text-fg-on-inverse-muted">{label}</dt>
                <dd className="font-serif text-base font-semibold break-words @min-[24rem]:text-lg @min-[30rem]:text-xl">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </header>
  );
}
