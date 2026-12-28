"use client";

import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { duration, ease, exitDuration } from "@/shared/lib";

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  closeLabel: string;
  footer?: ReactNode;
  children: ReactNode;
}

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  footer,
  children,
}: SheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <Dialog.Portal forceMount>
            <Dialog.Overlay forceMount asChild>
              <motion.div
                className="fixed inset-0 z-[1200] bg-[oklch(0.17_0.01_20/0.6)]"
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
                className="fixed inset-y-2 right-2 z-[1201] flex w-[min(38rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-xl border border-(--slab-outline-dark) bg-page shadow-slab-lift outline-none sm:inset-y-4 sm:right-4"
                initial={{ x: "105%" }}
                animate={{ x: 0 }}
                exit={{ x: "105%", transition: { duration: exitDuration(duration.medium) } }}
                transition={{ duration: duration.medium, ease: ease.drawer }}
              >
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 bg-inverse px-5 py-5 text-fg-on-inverse sm:px-6">
                  <div className="flex min-w-0 flex-col gap-1">
                    <Dialog.Title className="font-serif text-[min(1.5rem,7vw)] leading-tight font-semibold break-words">
                      {title}
                    </Dialog.Title>
                    {description ? (
                      <Dialog.Description className="text-sm text-fg-on-inverse-muted">
                        {description}
                      </Dialog.Description>
                    ) : null}
                  </div>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label={closeLabel}
                      className="-mr-2 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-fg-on-inverse/40 transition-[scale,background-color] duration-(--duration-fast) hover:bg-fg-on-inverse/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg-on-inverse active:scale-95"
                    >
                      <X aria-hidden="true" className="size-5" />
                    </button>
                  </Dialog.Close>
                </div>
                <div
                  tabIndex={0}
                  role="group"
                  aria-label={title}
                  className="@container flex flex-1 scroll-pb-28 flex-col overflow-y-auto *:shrink-0 p-5 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-line-brand sm:p-6"
                >
                  {children}
                </div>
                {footer ? (
                  <div className="border-t border-line bg-surface px-5 py-4 sm:px-6">{footer}</div>
                ) : null}
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}
