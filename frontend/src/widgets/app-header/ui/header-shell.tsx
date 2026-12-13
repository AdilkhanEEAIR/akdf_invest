"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/shared/lib";

export function HeaderShell({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => {
      setScrolled(window.scrollY > 4);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <header
      data-scrolled={scrolled || undefined}
      className={cn(
        "sticky top-0 z-[1000] border-b border-line bg-surface transition-shadow duration-(--duration-base) ease-out",
        scrolled && "shadow-sm",
      )}
    >
      {children}
    </header>
  );
}
