import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { riseStyle } from "./rise";
import { surfaceClass } from "./surface";

export interface FigureTile {
  key: string;
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
}

interface FigureTilesProps {
  label: string;
  items: readonly FigureTile[];
  className?: string;
}

export function FigureTiles({ label, items, className }: FigureTilesProps) {
  return (
    <dl
      aria-label={label}
      className={cn(
        "grid grid-cols-2 gap-3 @min-[64rem]:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]",
        className,
      )}
    >
      {items.map(({ key, label: name, value, icon: Icon }, index) => (
        <div
          key={key}
          className={cn(
            surfaceClass,
            "rise flex min-w-0 flex-col-reverse justify-end gap-1 p-4 @min-[40rem]:p-5",
          )}
          style={riseStyle(index)}
        >
          <dt className="flex items-center gap-1.5 text-sm text-fg-muted">
            {Icon ? <Icon aria-hidden="true" className="size-4 shrink-0" /> : null}
            {name}
          </dt>
          <dd className="font-serif text-2xl leading-8 font-semibold break-words text-fg tabular-nums">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
