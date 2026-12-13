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
                  "inline-flex min-h-9 items-center rounded-lg px-2 font-semibold text-fg-muted uppercase transition-colors duration-(--duration-fast) hover:bg-brand-subtle hover:text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand",
                  isCurrent && "bg-brand-soft text-fg-brand",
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
