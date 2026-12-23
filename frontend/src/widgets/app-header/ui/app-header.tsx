import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { A11yMenu } from "@/features/a11y-mode";
import { LocaleSwitch } from "@/features/locale-switch";
import { ThemeSwitch } from "@/features/theme-switch";
import { Link } from "@/shared/i18n";
import { Logo } from "@/shared/ui";
import { HeaderShell } from "./header-shell";
import { MobileNav } from "./mobile-nav";
import { navLinks } from "./nav-links";
import { UserMenu } from "./user-menu";

export function AppHeader({ notifications }: { notifications?: ReactNode }) {
  const t = useTranslations("widgets.app-header");

  return (
    <HeaderShell>
      <a
        href="#content"
        className="sr-only z-[1400] rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-fg-on-brand focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        {t("skip")}
      </a>
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-6 px-4 group-has-data-cabinet/app:max-w-none @min-[40rem]:px-6 large:h-auto large:flex-wrap large:gap-3 large:py-2">
        <Link
          href="/"
          aria-label={t("home")}
          className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-line-brand"
        >
          <Logo className="h-10 @min-[40rem]:h-11" />
        </Link>
        <nav aria-label={t("nav.label")} className="hidden flex-1 justify-center @min-[64rem]:flex">
          <ul className="flex items-center gap-1 group-has-data-cabinet/app:hidden">
            {navLinks.map((link) => (
              <li key={link.key}>
                <Link
                  href={link.href}
                  className="rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-fg transition-colors duration-(--duration-fast) hover:bg-brand-subtle hover:text-fg-brand focus-visible:outline-2 focus-visible:outline-line-brand"
                >
                  {t(`nav.${link.key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2 @min-[64rem]:ml-0">
          {notifications}
          <A11yMenu />
          <div className="hidden items-center gap-2 @min-[40rem]:flex">
            <ThemeSwitch />
            <LocaleSwitch />
          </div>
          <UserMenu />
          <MobileNav />
        </div>
      </div>
    </HeaderShell>
  );
}
