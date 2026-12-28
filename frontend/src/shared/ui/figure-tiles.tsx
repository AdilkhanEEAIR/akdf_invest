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
  extra?: ReactNode;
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
      {items.map(({ key, label: name, value, extra }, index) => (
        <div
          key={key}
          className={cn(surfaceClass, "rise flex min-w-0 flex-col gap-2 p-4 @min-[40rem]:p-5")}
          style={riseStyle(index)}
        >
          <dt className="text-sm text-fg-muted first-letter:uppercase">{name}</dt>
          <dd className="flex flex-col gap-3">
            <span className="font-serif text-xl leading-7 @min-[40rem]:text-2xl @min-[40rem]:leading-8 font-semibold break-words text-fg tabular-nums">
              {value}
            </span>
            {extra}
          </dd>
        </div>
      ))}
    </dl>
  );
}
