"use client";

import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/shared/lib";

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

interface Indicator {
  left: number;
  top: number;
  width: number;
}

export function Tabs<T extends string>({ label, tabs, value, onChange }: TabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<Indicator | null>(null);
  const [animated, setAnimated] = useState(false);

  const measure = useCallback(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]');
    if (!list || !active) {
      setIndicator(null);
      return;
    }
    setIndicator({
      left: active.offsetLeft,
      top: active.offsetTop + active.offsetHeight - 2,
      width: active.offsetWidth,
    });
  }, []);

  useLayoutEffect(() => {
    measure();
    const list = listRef.current;
    const active = list?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]');
    if (!list || !active) {
      return;
    }
    const start = active.offsetLeft - 8;
    const end = active.offsetLeft + active.offsetWidth + 8;
    if (start < list.scrollLeft) {
      list.scrollLeft = start;
    } else if (end > list.scrollLeft + list.clientWidth) {
      list.scrollLeft = end - list.clientWidth;
    }
  }, [measure, value, tabs]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") {
      return undefined;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => {
      observer.disconnect();
    };
  }, [measure]);

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      className="relative -mx-1 flex gap-x-3.5 overflow-x-auto border-b border-line px-1 pt-1 [scrollbar-width:thin] @min-[64rem]:gap-x-5"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`tab-${tab.id}`}
          aria-selected={tab.id === value}
          aria-controls={`panel-${tab.id}`}
          className={cn(
            "-mb-px shrink-0 rounded-t-md px-1 py-3 text-sm whitespace-nowrap transition-colors duration-(--duration-fast) ease-out outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand",
            tab.id === value ? "font-medium text-fg-brand" : "text-fg-muted hover:text-fg",
          )}
          onClick={(event) => {
            setAnimated(event.detail > 0);
            onChange(tab.id);
          }}
        >
          {tab.label}
        </button>
      ))}
      <span
        aria-hidden="true"
        data-slot="tabs-indicator"
        data-animated={animated || undefined}
        className={cn(
          "pointer-events-none absolute top-0 left-0 h-0.5 w-px origin-left rounded-full bg-brand",
          animated && "transition-transform duration-(--duration-base) ease-in-out",
          indicator ? "opacity-100" : "opacity-0",
        )}
        style={
          indicator
            ? {
                transform: `translate(${String(indicator.left)}px, ${String(indicator.top)}px) scaleX(${String(indicator.width)})`,
              }
            : undefined
        }
      />
    </div>
  );
}

export function TabPanel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} className="pt-4">
      {children}
    </div>
  );
}
