"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { duration, ease, exitDuration } from "@/shared/lib";
import { Button } from "./button";

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  closeLabel: string;
  children: ReactNode;
}

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  children,
}: SheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <Dialog.Portal forceMount>
            <Dialog.Overlay forceMount asChild>
              <motion.div
                className="fixed inset-0 z-[1200] bg-fg/40"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: duration.base, ease: ease.out }}
              />
            </Dialog.Overlay>
            <Dialog.Content
              forceMount
              asChild
              {...(description ? {} : { "aria-describedby": undefined })}
            >
              <motion.div
                className="fixed inset-y-0 right-0 z-[1201] flex w-[min(30rem,100vw)] flex-col bg-surface shadow-lg outline-none"
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%", transition: { duration: exitDuration(duration.medium) } }}
                transition={{ duration: duration.medium, ease: ease.drawer }}
              >
                <div className="flex items-start justify-between gap-4 border-b border-line p-6">
                  <div className="flex flex-col gap-1">
                    <Dialog.Title className="text-xl font-semibold tracking-tight text-fg">
                      {title}
                    </Dialog.Title>
                    {description ? (
                      <Dialog.Description className="text-sm text-fg-muted">
                        {description}
                      </Dialog.Description>
                    ) : null}
                  </div>
                  <Dialog.Close asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={closeLabel}>
                      <X aria-hidden="true" className="size-5" />
                    </Button>
                  </Dialog.Close>
                </div>
                <div className="flex-1 overflow-y-auto p-6">{children}</div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}
