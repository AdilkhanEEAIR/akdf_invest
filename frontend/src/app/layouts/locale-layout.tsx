import "../styles/globals.css";
import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { routing } from "@/shared/i18n";
import { AppFooter } from "@/widgets/app-footer";
import { AssistantWidget } from "@/widgets/assistant-widget";
import { AppHeader } from "@/widgets/app-header";
import { NotificationsBell } from "@/widgets/notifications-bell";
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

  return (
    <html lang={locale} className={fontVariables}>
      <body className="flex min-h-screen flex-col">
        <NextIntlClientProvider>
          <QueryProvider>
            <AppHeader notifications={<NotificationsBell />} />
            <div className="flex-1">{children}</div>
            <AppFooter />
            <AssistantWidget />
          </QueryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
