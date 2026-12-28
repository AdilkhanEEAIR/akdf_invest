"use client";

import { Check, ChevronDown, Globe } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { Link, routing, usePathname } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import {
  Button,
  menuContentClass,
  menuItemClass,
  menuItemSelectedClass,
  menuMotion,
} from "@/shared/ui";

export function LocaleSwitch() {
  const t = useTranslations("features.locale-switch");
  const active = useLocale();
  const current = routing.locales.find((locale) => locale === active) ?? routing.defaultLocale;
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <DropdownMenu.Root modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label={t("current", { code: current.toUpperCase(), name: t(`names.${current}`) })}
          className="gap-1.5 px-2.5 font-semibold uppercase"
        >
          <Globe aria-hidden="true" className="size-4" />
          {current}
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-3.5 transition-transform duration-(--duration-fast) ease-out",
              open && "rotate-180",
            )}
          />
        </Button>
      </DropdownMenu.Trigger>
      <AnimatePresence>
        {open ? (
          <DropdownMenu.Portal forceMount>
            <DropdownMenu.Content forceMount asChild align="end" sideOffset={6}>
              <motion.div className={cn(menuContentClass, "min-w-40")} {...menuMotion}>
                {routing.locales.map((locale) => (
                  <DropdownMenu.Item
                    key={locale}
                    asChild
                    className={cn(menuItemClass, locale === current && menuItemSelectedClass)}
                  >
                    <Link
                      href={pathname}
                      locale={locale}
                      lang={locale}
                      hrefLang={locale}
                      aria-current={locale === current ? "true" : undefined}
                    >
                      <span className="flex-1">{t(`names.${locale}`)}</span>
                      {locale === current ? <Check aria-hidden="true" /> : null}
                    </Link>
                  </DropdownMenu.Item>
                ))}
              </motion.div>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        ) : null}
      </AnimatePresence>
    </DropdownMenu.Root>
  );
}
