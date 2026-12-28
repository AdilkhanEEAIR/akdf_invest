"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/shared/lib";
import { SlidingPill } from "./sliding-pill";

export interface TabItem<T extends string> {
  id: T;
  label: string;
}

interface TabsProps<T extends string> {
  label: string;
  tabs: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
}

const item =
  "shrink-0 rounded-[10px] px-3 py-2.5 text-sm font-medium whitespace-nowrap @min-[64rem]:px-3.5";
const list = "gap-0.5 p-1.5";

export function Tabs<T extends string>({ label, tabs, value, onChange }: TabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const [animated, setAnimated] = useState(false);

  useLayoutEffect(() => {
    const element = listRef.current;
    const active = element?.querySelector<HTMLElement>('[data-pill="active"]');
    if (!element || !active) {
      return;
    }
    const start = active.offsetLeft - 8;
    const end = active.offsetLeft + active.offsetWidth + 8;
    if (start < element.scrollLeft) {
      element.scrollLeft = start;
    } else if (end > element.scrollLeft + element.clientWidth) {
      element.scrollLeft = end - element.clientWidth;
    }
  }, [value, tabs]);

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      className={cn(
        "relative flex w-fit max-w-full overflow-x-auto rounded-2xl border border-line bg-surface shadow-sm [scrollbar-width:none]",
        list,
      )}
    >
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`panel-${tab.id}`}
            data-pill={selected ? "active" : undefined}
            className={cn(
              item,
              "transition-colors duration-(--duration-fast) ease-out focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-line-brand",
              selected
                ? "text-fg-brand large:bg-brand-soft"
                : "text-fg-muted hover:bg-brand-subtle hover:text-fg",
            )}
            onClick={(event) => {
              setAnimated(event.detail > 0);
              onChange(tab.id);
            }}
          >
            {tab.label}
          </button>
        );
      })}
      <SlidingPill
        labels={tabs.map((tab) => tab.label)}
        active={tabs.findIndex((tab) => tab.id === value)}
        animated={animated}
        itemClassName={item}
        className={list}
      />
    </div>
  );
}

export function TabPanel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div
      key={id}
      role="tabpanel"
      id={`panel-${id}`}
      aria-labelledby={`tab-${id}`}
      className="tab-enter pt-1"
    >
      {children}
    </div>
  );
}
