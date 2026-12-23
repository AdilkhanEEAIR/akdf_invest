"use client";

import { AnimatePresence, motion } from "motion/react";
import { Tooltip as TooltipPrimitive } from "radix-ui";
import { useState, type ReactNode } from "react";
import { cn, duration, ease, exitDuration } from "@/shared/lib";

export function TooltipProvider({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <TooltipPrimitive.Provider delayDuration={400} skipDelayDuration={300}>
      {children}
    </TooltipPrimitive.Provider>
  );
}

interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  className?: string | undefined;
}

export function Tooltip({ content, children, side = "top", className }: TooltipProps) {
  const [open, setOpen] = useState(false);

  return (
    <TooltipPrimitive.Root open={open} onOpenChange={setOpen}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <AnimatePresence>
        {open ? (
          <TooltipPrimitive.Portal forceMount>
            <TooltipPrimitive.Content forceMount asChild side={side} sideOffset={6}>
              <motion.div
                data-slot="tooltip"
                className={cn(
                  "z-[1300] max-w-xs origin-(--radix-tooltip-content-transform-origin) rounded-lg bg-inverse px-2.5 py-1.5 text-xs font-medium text-fg-on-inverse shadow-md",
                  className,
                )}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, transition: { duration: exitDuration(duration.base) } }}
                transition={{ duration: duration.base, ease: ease.out }}
              >
                {content}
              </motion.div>
            </TooltipPrimitive.Content>
          </TooltipPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </TooltipPrimitive.Root>
  );
}
