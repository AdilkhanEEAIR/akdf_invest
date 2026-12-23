"use client";

import { Menu as MenuIcon, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { roleHomePath, useCurrentSession } from "@/entities/session";
import { LocaleSwitch } from "@/features/locale-switch";
import { LogoutButton } from "@/features/logout";
import { ThemeSwitch } from "@/features/theme-switch";
import { Link } from "@/shared/i18n";
import { duration, ease, exitDuration } from "@/shared/lib";
import { Avatar, Button } from "@/shared/ui";
import { navLinks } from "./nav-links";
import { useUserCaption } from "./user-menu";

function MobileCaption({
  session,
}: {
  session: NonNullable<ReturnType<typeof useCurrentSession>["data"]>;
}) {
  return <span className="text-xs break-words text-fg-muted">{useUserCaption(session)}</span>;
}

export function MobileNav() {
  const t = useTranslations("widgets.app-header");
  const [open, setOpen] = useState(false);
  const { data: session } = useCurrentSession();

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="group-has-data-cabinet/app:@min-[40rem]:hidden @min-[64rem]:hidden"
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
                {session ? (
                  <div className="mb-3 flex flex-col gap-1 rounded-xl bg-sunken p-3 @min-[40rem]:hidden">
                    <div className="flex items-center gap-3">
                      <Avatar name={session.user.full_name} />
                      <div className="flex min-w-0 flex-col leading-tight">
                        <span className="truncate text-sm font-semibold text-fg">
                          {session.user.full_name}
                        </span>
                        <MobileCaption session={session} />
                      </div>
                    </div>
                    <Link
                      href={roleHomePath(session.user.role)}
                      className="mt-2 rounded-lg px-2 py-2 text-sm font-medium text-fg-brand transition-colors duration-(--duration-fast) hover:bg-brand-subtle"
                      onClick={() => {
                        setOpen(false);
                      }}
                    >
                      {t("myCabinet")}
                    </Link>
                  </div>
                ) : null}
                <div className="flex flex-col gap-2 group-has-data-cabinet/app:hidden">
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
                </div>
                <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4 @min-[40rem]:hidden">
                  <div className="flex items-center justify-between gap-3 text-sm text-fg-muted">
                    {t("theme")}
                    <ThemeSwitch />
                  </div>
                  <div className="flex items-center justify-between gap-3 text-sm text-fg-muted">
                    {t("language")}
                    <LocaleSwitch />
                  </div>
                  {session ? (
                    <Link
                      href="/profile"
                      className="rounded-lg px-3 py-2.5 text-sm font-medium text-fg transition-colors duration-(--duration-fast) hover:bg-brand-subtle hover:text-fg-brand"
                      onClick={() => {
                        setOpen(false);
                      }}
                    >
                      {t("profile")}
                    </Link>
                  ) : null}
                  {session ? (
                    <LogoutButton
                      onStart={() => {
                        setOpen(false);
                      }}
                    />
                  ) : null}
                </div>
              </motion.nav>
            </Dialog.Content>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}
