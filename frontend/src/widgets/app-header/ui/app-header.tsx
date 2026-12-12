import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LocaleSwitch } from "@/features/locale-switch";
import { Link } from "@/shared/i18n";
import { UserMenu } from "./user-menu";

export function AppHeader({ notifications }: { notifications?: ReactNode }) {
  const t = useTranslations("app");

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
        <Link
          href="/"
          className="rounded-sm font-semibold tracking-tight focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {t("name")}
        </Link>
        <div className="flex items-center gap-3">
          {notifications}
          <LocaleSwitch />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
