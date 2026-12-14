import type { ReactNode, Ref } from "react";
import { cn } from "@/shared/lib";

export function ConditionCard({
  title,
  value,
  detail,
  className,
  ref,
  children,
}: {
  title: string;
  value?: string | undefined;
  detail?: string | undefined;
  className?: string | undefined;
  ref?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  return (
    <div
      ref={ref}
      className={cn(
        "flex flex-col rounded-2xl border border-line bg-surface p-6 @min-[40rem]:p-8",
        className,
      )}
    >
      <h3 className="font-semibold text-fg">{title}</h3>
      {value ? (
        <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-serif text-4xl font-semibold text-fg-brand">{value}</span>
          {detail ? <span className="text-sm text-fg-muted">{detail}</span> : null}
        </p>
      ) : null}
      {children}
    </div>
  );
}
