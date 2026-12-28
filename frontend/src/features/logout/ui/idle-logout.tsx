"use client";

import { useTranslations } from "next-intl";
import { useCurrentSession } from "@/entities/session";
import { ConfirmDialog } from "@/shared/ui";
import { useIdle } from "../model/use-idle";
import { useLogout } from "../model/use-logout";

function IdleWatch() {
  const t = useTranslations("features.logout");
  const { logout, endIdle } = useLogout();
  const { asking, stay } = useIdle(endIdle);

  return (
    <ConfirmDialog
      open={asking}
      focusConfirm
      onOpenChange={(open) => {
        if (!open) {
          stay();
        }
      }}
      title={t("idle.title")}
      description={t("idle.description")}
      confirmLabel={t("idle.stay")}
      cancelLabel={t("submit")}
      onConfirm={stay}
      onCancel={logout}
    />
  );
}

export function IdleLogout() {
  const { data: session } = useCurrentSession();
  return session ? <IdleWatch key={session.user.id} /> : null;
}
