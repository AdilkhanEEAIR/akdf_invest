"use client";

import { UserRound } from "lucide-react";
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
        <span className="hidden @min-[48rem]:contents">
          <Link href="/precheck" className={buttonVariants({ variant: "outline", size: "sm" })}>
            {t("checkProject")}
          </Link>
        </span>
        <Link href="/login" className={buttonVariants({ size: "sm" })}>
          {t("signIn")}
        </Link>
      </div>
    );
  }
  return (
    <div className="hidden items-center gap-2 text-sm @min-[40rem]:flex">
      <span className="hidden text-fg-muted @min-[96rem]:inline">
        {t("signedInAs", { name: session.user.full_name })}
      </span>
      <Link
        href="/profile"
        aria-label={t("profile")}
        className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
      >
        <UserRound aria-hidden="true" className="size-5" />
      </Link>
      <LogoutButton />
    </div>
  );
}
