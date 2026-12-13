"use client";

import { MotionConfig } from "motion/react";
import { useSyncExternalStore, type ReactNode } from "react";
import { TooltipProvider } from "@/shared/ui";

type Reduced = "user" | "always";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-a11y-motion"] });
  return () => {
    observer.disconnect();
  };
}

function snapshot(): Reduced {
  return document.documentElement.getAttribute("data-a11y-motion") === "off" ? "always" : "user";
}

function serverSnapshot(): Reduced {
  return "user";
}

export function MotionProvider({ children }: Readonly<{ children: ReactNode }>) {
  const reduced = useSyncExternalStore(subscribe, snapshot, serverSnapshot);

  return (
    <MotionConfig reducedMotion={reduced}>
      <TooltipProvider>{children}</TooltipProvider>
    </MotionConfig>
  );
}
