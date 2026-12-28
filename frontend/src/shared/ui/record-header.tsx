import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib";

interface RecordHeaderProps {
  title: ReactNode;
  breadcrumbs?: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  photo?: { src: string; focus: string } | undefined;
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
  photo,
  figures = [],
  figuresLabel,
  children,
}: RecordHeaderProps) {
  return (
    <header className="flex flex-col gap-3">
      {breadcrumbs}
      <div className="relative isolate overflow-hidden rounded-3xl bg-inverse text-fg-on-inverse shadow-md ring-1 ring-line">
        {photo ? (
          <div
            aria-hidden="true"
            data-record-photo=""
            className="absolute inset-y-0 right-0 -z-10 hidden w-3/5 @min-[48rem]:block"
          >
            <Image
              src={photo.src}
              alt=""
              fill
              preload
              sizes="(min-width: 768px) 50vw, 1px"
              data-illustration=""
              style={{ objectPosition: photo.focus }}
              className="record-photo object-cover"
            />
            <span className="absolute inset-0 bg-linear-to-r from-inverse via-inverse/75 to-inverse/25" />
          </div>
        ) : null}
        <div className="flex flex-col gap-6 p-5 @min-[40rem]:p-7">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
            <div className="flex min-w-0 flex-1 basis-72 flex-col gap-2.5">
              {meta ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-fg-on-inverse-muted">
                  {meta}
                </div>
              ) : null}
              <h1 className="font-serif text-2xl leading-8 font-semibold text-balance break-words @min-[40rem]:text-[2rem] @min-[40rem]:leading-10">
                {title}
              </h1>
              {description ? (
                <p className="max-w-2xl text-fg-on-inverse-muted">{description}</p>
              ) : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
          {figures.length > 0 ? (
            <dl
              aria-label={figuresLabel}
              className="grid grid-cols-2 gap-2 @min-[48rem]:flex @min-[48rem]:flex-wrap"
            >
              {figures.map(({ key, label, value }, index) => (
                <div
                  key={key}
                  className={cn(
                    "flex min-w-0 flex-col-reverse justify-end gap-0.5 rounded-xl bg-inverse/70 px-4 py-3 ring-1 ring-fg-on-inverse/20 @max-[30rem]:px-3 @min-[48rem]:min-w-28",
                    index === 0 && figures.length % 2 === 1 && "col-span-2",
                  )}
                >
                  <dt className="text-xs text-fg-on-inverse-muted">{label}</dt>
                  <dd className="leading-6 font-semibold break-words tabular-nums @min-[30rem]:text-lg">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {children}
        </div>
      </div>
    </header>
  );
}
