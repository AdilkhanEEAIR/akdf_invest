"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/shared/lib";

const HIDDEN = "inset(0px 100% 0px 0px round 10px)";
const ACTIVE = '[data-pill="active"]';

interface SlidingPillProps {
  labels: readonly string[];
  active: number;
  animated: boolean;
  itemClassName: string;
  className?: string;
}

export function SlidingPill({
  labels,
  active,
  animated,
  itemClassName,
  className,
}: SlidingPillProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [clip, setClip] = useState(HIDDEN);
  const line = labels.join("\n");

  const measure = useCallback(() => {
    const layer = layerRef.current;
    const item = layer?.parentElement?.querySelector<HTMLElement>(ACTIVE);
    if (!layer || !item) {
      setClip(HIDDEN);
      return;
    }
    const top = item.offsetTop;
    const left = item.offsetLeft;
    const right = layer.offsetWidth - left - item.offsetWidth;
    const bottom = layer.offsetHeight - top - item.offsetHeight;
    setClip(
      `inset(${String(top)}px ${String(right)}px ${String(bottom)}px ${String(left)}px round 10px)`,
    );
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [measure, active, line]);

  useLayoutEffect(() => {
    const list = layerRef.current?.parentElement;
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
      ref={layerRef}
      aria-hidden="true"
      data-slot="sliding-pill"
      data-animated={animated || undefined}
      className={cn(
        "pointer-events-none absolute top-0 left-0 flex w-max min-w-full bg-brand text-fg-on-brand large:hidden",
        animated && "transition-[clip-path] duration-(--duration-medium) ease-in-out",
        className,
      )}
      style={{ clipPath: clip }}
    >
      {labels.map((label) => (
        <span
          key={label}
          data-label={label}
          className={cn(itemClassName, "before:content-[attr(data-label)]")}
        />
      ))}
    </div>
  );
}
