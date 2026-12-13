import "../styles/globals.css";
import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { routing } from "@/shared/i18n";
import {
  A11Y_COOKIE,
  a11yAttributes,
  parseA11y,
  parseTheme,
  THEME_COOKIE,
  themeAttribute,
} from "@/shared/lib";
import { ToastProvider } from "@/shared/ui";
import { A11yToolbar } from "@/widgets/a11y-toolbar";
import { AppFooter } from "@/widgets/app-footer";
import { AssistantWidget } from "@/widgets/assistant-widget";
import { AppHeader } from "@/widgets/app-header";
import { NotificationsBell } from "@/widgets/notifications-bell";
import { LargeTextTables } from "../providers/large-text-tables";
import { MotionProvider } from "../providers/motion-provider";
import { QueryProvider } from "../providers/query-provider";
import { fontVariables } from "../styles/fonts";

interface LocaleLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

export function generateLocaleParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateLocaleMetadata({
  params,
}: Omit<LocaleLayoutProps, "children">): Promise<Metadata> {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  const t = await getTranslations({ locale, namespace: "app" });

  return {
    title: t("name"),
    description: t("description"),
  };
}

export async function LocaleLayout({ children, params }: Readonly<LocaleLayoutProps>) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  const jar = await cookies();
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  const a11y = parseA11y(jar.get(A11Y_COOKIE)?.value);

  return (
    <html
      lang={locale}
      className={fontVariables}
      data-theme={themeAttribute(theme)}
      {...a11yAttributes(a11y)}
    >
      <body className="flex min-h-screen flex-col">
        <NextIntlClientProvider>
          <QueryProvider>
            <MotionProvider>
              <ToastProvider>
                <A11yToolbar initial={a11y} />
                <AppHeader notifications={<NotificationsBell />} />
                <div id="content" tabIndex={-1} className="flex-1 outline-none">
                  {children}
                </div>
                <AppFooter />
                <AssistantWidget />
                <LargeTextTables />
              </ToastProvider>
            </MotionProvider>
          </QueryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
