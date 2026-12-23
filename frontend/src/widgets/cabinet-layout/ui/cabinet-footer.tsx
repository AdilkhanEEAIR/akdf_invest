"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";

export function CabinetFooter() {
  const t = useTranslations("widgets.cabinet-layout");

  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line px-4 py-4 text-xs text-fg-muted group-has-data-bottom-bar/app:pb-24 @min-[40rem]:px-8 @min-[48rem]:group-has-data-bottom-bar/app:pb-4">
      <p>{t("disclaimer")}</p>
      <Link
        href={{ pathname: "/", hash: "fund-conditions" }}
        className="rounded font-medium text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
      >
        {t("conditions")}
      </Link>
    </footer>
  );
}
