"use client";

import { Menu as MenuIcon, MessageCircleMore, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { useState } from "react";
import type { UserRole } from "@/entities/session";
import { openAssistant } from "@/features/assistant-chat";
import { duration, ease, exitDuration } from "@/shared/lib";
import { Button } from "@/shared/ui";
import { CabinetSidebar } from "./cabinet-sidebar";

export function CabinetMobileNav({ role }: { role: UserRole }) {
  const t = useTranslations("widgets.cabinet-layout");
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <div className="flex items-center justify-between gap-3">
        <Dialog.Trigger asChild>
          <Button variant="outline" size="sm">
            <MenuIcon aria-hidden="true" />
            {t(`roles.${role}`)}
          </Button>
        </Dialog.Trigger>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={t("assistant")}
          onClick={(event) => {
            openAssistant(event.currentTarget);
          }}
        >
          <MessageCircleMore aria-hidden="true" className="size-5" />
        </Button>
      </div>
      <AnimatePresence>
        {open ? (
          <Dialog.Portal forceMount>
            <Dialog.Overlay forceMount asChild>
              <motion.div
                className="fixed inset-0 z-[1100] bg-fg/40"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: duration.base, ease: ease.out }}
              />
            </Dialog.Overlay>
            <Dialog.Content forceMount asChild aria-describedby={undefined}>
              <motion.div
                className="fixed inset-y-0 left-0 z-[1101] flex w-[min(18rem,85vw)] flex-col gap-4 bg-inverse p-5 shadow-lg outline-none"
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%", transition: { duration: exitDuration(duration.medium) } }}
                transition={{ duration: duration.medium, ease: ease.drawer }}
              >
                <div className="flex items-center justify-between">
                  <Dialog.Title className="text-base font-semibold text-fg-on-inverse">
                    {t("navigation")}
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("close")}
                      className="text-fg-on-inverse hover:bg-fg-on-inverse/10 hover:text-fg-on-inverse"
                    >
                      <X aria-hidden="true" className="size-5" />
                    </Button>
                  </Dialog.Close>
                </div>
                <CabinetSidebar
                  role={role}
                  onNavigate={() => {
                    setOpen(false);
                  }}
                />
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}
