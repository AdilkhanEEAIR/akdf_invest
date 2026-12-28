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
      className={cn(surfaceClass, "flex min-w-0 flex-col", anchor && "scroll-mt-24", className)}
    >
      <div
        className={cn(
          "flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-3.5 @min-[40rem]:px-6",
          children ? "border-b border-line" : null,
        )}
      >
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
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
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children ? (
        <div
          className={cn("flex min-w-0 flex-1 flex-col gap-4 p-5 @min-[40rem]:p-6", bodyClassName)}
        >
          {children}
        </div>
      ) : null}
    </section>
  );
}

export function CountMark({ value }: { value: number }) {
  return <span className="text-sm font-medium text-fg-muted tabular-nums">{value}</span>;
}
