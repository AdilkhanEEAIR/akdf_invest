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
      <Link href="/login" className={buttonVariants({ variant: "outline", size: "sm" })}>
        {t("signIn")}
      </Link>
    );
  }
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="hidden text-muted-foreground sm:inline">
        {t("signedInAs", { name: session.user.full_name })}
      </span>
      <LogoutButton />
    </div>
  );
}
