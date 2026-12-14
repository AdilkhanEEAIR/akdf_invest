"use client";

import { useTranslations } from "next-intl";
import { useCurrentSession } from "@/entities/session";
import { LogoutButton } from "@/features/logout";
import { Link } from "@/shared/i18n";
import { buttonVariants } from "@/shared/ui";

export function UserMenu() {
  const t = useTranslations("widgets.app-header");
  const { data: session, isPending } = useCurrentSession();

  if (isPending) {
    return null;
  }
  if (!session) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/precheck"
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "hidden @min-[48rem]:inline-flex",
          })}
        >
          {t("checkProject")}
        </Link>
        <Link href="/login" className={buttonVariants({ size: "sm" })}>
          {t("signIn")}
        </Link>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="hidden text-fg-muted @min-[96rem]:inline">
        {t("signedInAs", { name: session.user.full_name })}
      </span>
      <LogoutButton />
    </div>
  );
}
