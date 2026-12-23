"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlertDialog } from "radix-ui";
import type { ReactNode } from "react";
import { duration, ease, exitDuration } from "@/shared/lib";
import { Button } from "./button";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  tone?: "default" | "danger";
  pending?: boolean;
  confirmDisabled?: boolean;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  tone = "default",
  pending = false,
  confirmDisabled = false,
  children,
}: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <AlertDialog.Portal forceMount>
            <AlertDialog.Overlay forceMount asChild>
              <motion.div
                className="fixed inset-0 z-[1200] bg-fg/45"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: duration.base, ease: ease.out }}
              />
            </AlertDialog.Overlay>
            <AlertDialog.Content forceMount asChild>
              <motion.div
                data-slot="confirm-dialog"
                className="fixed top-1/2 left-1/2 z-[1201] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-2xl border-2 border-line-card bg-surface p-7 shadow-lg outline-none"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{
                  opacity: 0,
                  scale: 0.98,
                  transition: { duration: exitDuration(duration.medium) },
                }}
                transition={{ duration: duration.medium, ease: ease.out }}
              >
                <AlertDialog.Title className="text-xl font-semibold text-fg">
                  {title}
                </AlertDialog.Title>
                {description ? (
                  <AlertDialog.Description className="text-sm text-fg-muted">
                    {description}
                  </AlertDialog.Description>
                ) : (
                  <AlertDialog.Description className="sr-only">{title}</AlertDialog.Description>
                )}
                {children}
                <div className="flex flex-wrap justify-end gap-3 pt-2">
                  <AlertDialog.Cancel asChild>
                    <Button variant="outline">{cancelLabel}</Button>
                  </AlertDialog.Cancel>
                  <Button
                    variant={tone === "danger" ? "destructive" : "default"}
                    loading={pending}
                    disabled={confirmDisabled}
                    onClick={onConfirm}
                  >
                    {confirmLabel}
                  </Button>
                </div>
              </motion.div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        ) : null}
      </AnimatePresence>
    </AlertDialog.Root>
  );
}
