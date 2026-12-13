"use client";

import { Menu as MenuIcon, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { Link } from "@/shared/i18n";
import { duration, ease, exitDuration } from "@/shared/lib";
import { Button } from "@/shared/ui";
import { navLinks } from "./nav-links";

export function MobileNav() {
  const t = useTranslations("widgets.app-header");
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden large:inline-flex!"
          aria-label={t("openMenu")}
        >
          <MenuIcon aria-hidden="true" className="size-5" />
        </Button>
      </Dialog.Trigger>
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
              <motion.nav
                className="fixed inset-y-0 right-0 z-[1101] flex w-[min(20rem,85vw)] flex-col gap-2 bg-surface p-6 shadow-lg outline-none"
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%", transition: { duration: exitDuration(duration.medium) } }}
                transition={{ duration: duration.medium, ease: ease.drawer }}
              >
                <div className="mb-4 flex items-center justify-between">
                  <Dialog.Title className="text-base font-semibold text-fg">
                    {t("nav.label")}
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={t("closeMenu")}>
                      <X aria-hidden="true" className="size-5" />
                    </Button>
                  </Dialog.Close>
                </div>
                {navLinks.map((link) => (
                  <Link
                    key={link.key}
                    href={link.href}
                    className="rounded-lg px-3 py-3 text-base font-medium text-fg transition-colors duration-(--duration-fast) hover:bg-brand-subtle hover:text-fg-brand"
                    onClick={() => {
                      setOpen(false);
                    }}
                  >
                    {t(`nav.${link.key}`)}
                  </Link>
                ))}
                <Button asChild variant="outline" className="mt-4">
                  <Link
                    href="/precheck"
                    onClick={() => {
                      setOpen(false);
                    }}
                  >
                    {t("checkProject")}
                  </Link>
                </Button>
              </motion.nav>
            </Dialog.Content>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}
