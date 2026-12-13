"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/shared/lib";

interface UpdatedMarkProps {
  value: string | number | null;
  children: ReactNode;
  className?: string;
}

export function UpdatedMark({ value, children, className }: UpdatedMarkProps) {
  const [previous, setPrevious] = useState(value);
  const [flashes, setFlashes] = useState(0);

  if (previous !== value) {
    setPrevious(value);
    setFlashes(flashes + 1);
  }

  return (
    <span
      key={flashes}
      data-updated={flashes > 0 || undefined}
      className={cn("inline-flex rounded-full", flashes > 0 && "updated-flash", className)}
    >
      {children}
    </span>
  );
}
