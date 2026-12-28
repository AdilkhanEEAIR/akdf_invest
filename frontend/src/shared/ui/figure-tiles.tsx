import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { riseStyle } from "./rise";
import { surfaceClass } from "./surface";

export interface FigureTile {
  key: string;
  label: string;
  value: ReactNode;
  extra?: ReactNode;
}

interface FigureTilesProps {
  label: string;
  items: readonly FigureTile[];
  className?: string;
}

export function FigureTiles({ label, items, className }: FigureTilesProps) {
  return (
    <dl aria-label={label} data-row="4" className={cn("card-grid grid gap-3", className)}>
      {items.map(({ key, label: name, value, extra }, index) => (
        <div
          key={key}
          className={cn(surfaceClass, "rise flex min-w-0 flex-col gap-2 p-4 @min-[40rem]:p-5")}
          style={riseStyle(index)}
        >
          <dt className="text-sm text-fg-muted first-letter:uppercase">{name}</dt>
          <dd className="flex flex-col gap-3">
            <span className="font-serif text-xl leading-7 @min-[40rem]:text-2xl @min-[40rem]:leading-8 font-semibold break-words text-fg">
              {value}
            </span>
            {extra}
          </dd>
        </div>
      ))}
    </dl>
  );
}
