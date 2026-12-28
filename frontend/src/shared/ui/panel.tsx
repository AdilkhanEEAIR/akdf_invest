import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { surfaceClass } from "./surface";

interface PanelProps {
  id: string;
  title: ReactNode;
  icon?: LucideIcon;
  count?: number | undefined;
  description?: ReactNode;
  actions?: ReactNode;
  heading?: "h2" | "h3";
  anchor?: string;
  className?: string;
  bodyClassName?: string;
  children?: ReactNode;
}

export function Panel({
  id,
  title,
  icon: Icon,
  count,
  description,
  actions,
  heading: Heading = "h2",
  anchor,
  className,
  bodyClassName,
  children,
}: PanelProps) {
  return (
    <section
      id={anchor}
      aria-labelledby={id}
      data-slot="panel"
      className={cn(
        surfaceClass,
        "flex min-w-0 flex-col gap-5 p-5 @min-[40rem]:p-6",
        anchor && "scroll-mt-24",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-60 items-start gap-3">
          {Icon ? (
            <span
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-fg-brand"
            >
              <Icon className="size-[18px]" />
            </span>
          ) : null}
          <div className={cn("flex min-w-0 flex-col gap-1", Icon && "pt-1")}>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <Heading
                id={id}
                data-slot="panel-title"
                className="scroll-mt-24 text-lg leading-7 font-semibold text-fg"
              >
                {title}
              </Heading>
              {count === undefined ? null : <CountMark value={count} />}
            </div>
            {description ? (
              <div className="max-w-2xl text-sm text-fg-muted">{description}</div>
            ) : null}
          </div>
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children ? (
        <div className={cn("flex min-w-0 flex-col gap-4", bodyClassName)}>{children}</div>
      ) : null}
    </section>
  );
}

export function CountMark({ value }: { value: number }) {
  return (
    <span className="min-w-7 rounded-full bg-sunken px-2 py-0.5 text-center text-xs font-semibold text-fg-muted tabular-nums">
      {value}
    </span>
  );
}
