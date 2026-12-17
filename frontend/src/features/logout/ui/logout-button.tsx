"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/shared/ui";
import { useLogout } from "../model/use-logout";

export function LogoutButton({ onStart }: { onStart?: () => void }) {
  const t = useTranslations("features.logout");
  const { logout, isPending } = useLogout();

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={isPending}
      onClick={() => {
        onStart?.();
        logout();
      }}
    >
      {t("submit")}
    </Button>
  );
}
