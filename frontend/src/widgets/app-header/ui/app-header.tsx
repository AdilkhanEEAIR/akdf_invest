import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { A11yButton } from "@/features/a11y-mode";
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
  const app = useTranslations("app");

  return (
    <HeaderShell>
      <a
        href="#content"
        className="sr-only z-[1400] rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-fg-on-brand focus:not-sr-only focus:absolute focus:top-3 focus:left-3"
      >
        {t("skip")}
      </a>
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-6 px-4 sm:px-6 large:h-auto large:flex-wrap large:gap-3 large:py-2">
        <Link
          href="/"
          className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-line-brand"
        >
          <Logo
            name={app("name")}
            caption={t("caption")}
            className="[&>span>span:last-child]:hidden sm:[&>span>span:last-child]:inline large:[&>span>span:last-child]:hidden!"
          />
        </Link>
        <nav
          aria-label={t("nav.label")}
          className="hidden flex-1 justify-center lg:flex large:hidden!"
        >
          <ul className="flex items-center gap-1">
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
        <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2 lg:ml-0">
          {notifications}
          <A11yButton />
          <ThemeSwitch />
          <LocaleSwitch />
          <UserMenu />
          <MobileNav />
        </div>
      </div>
    </HeaderShell>
  );
}
