"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, routing, usePathname } from "@/shared/i18n";
import { cn } from "@/shared/lib";

export function LocaleSwitch() {
  const t = useTranslations("features.locale-switch");
  const currentLocale = useLocale();
  const pathname = usePathname();

  return (
    <nav aria-label={t("label")}>
      <ul className="flex items-center gap-1 text-sm">
        {routing.locales.map((locale) => {
          const isCurrent = locale === currentLocale;

          return (
            <li key={locale}>
              <Link
                href={pathname}
                locale={locale}
                lang={locale}
                hrefLang={locale}
                aria-label={t(`names.${locale}`)}
                aria-current={isCurrent ? "true" : undefined}
                className={cn(
                  "rounded-md px-2 py-1 font-medium uppercase text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  isCurrent && "bg-secondary text-secondary-foreground",
                )}
              >
                {locale}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
