"use client";

import { useState } from "react";
import { cn } from "@/shared/lib";
import { SlidingPill } from "./sliding-pill";

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

interface SegmentedProps<T extends string> {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

const item = "shrink-0 rounded-[10px] px-4 py-2 text-sm font-medium whitespace-nowrap";
const list = "gap-1 p-1";

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: SegmentedProps<T>) {
  const [animated, setAnimated] = useState(false);

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "relative flex w-fit max-w-full overflow-x-auto rounded-[14px] border border-line bg-surface shadow-sm [scrollbar-width:none]",
        list,
        className,
      )}
    >
      {options.map((option) => {
        const pressed = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={pressed}
            data-pill={pressed ? "active" : undefined}
            className={cn(
              item,
              "transition-colors duration-(--duration-fast) ease-out focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-line-brand",
              pressed
                ? "text-fg-brand large:bg-brand-soft"
                : "text-fg-muted hover:bg-brand-subtle hover:text-fg",
            )}
            onClick={(event) => {
              setAnimated(event.detail > 0);
              onChange(option.id);
            }}
          >
            {option.label}
          </button>
        );
      })}
      <SlidingPill
        labels={options.map((option) => option.label)}
        active={options.findIndex((option) => option.id === value)}
        animated={animated}
        itemClassName={item}
        className={list}
      />
    </div>
  );
}
