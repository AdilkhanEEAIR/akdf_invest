"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { logoutRequest, replaceSession } from "@/entities/session";
import { useRouter } from "@/shared/i18n";
import { Button, useToast } from "@/shared/ui";

export function LogoutButton() {
  const t = useTranslations("features.logout");
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const logout = useMutation({
    mutationFn: logoutRequest,
    onSettled: (_data, error) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      replaceSession(queryClient, null);
      toast.show(
        error
          ? { title: t("offline"), description: t("offlineHint"), tone: "danger", icon: WifiOff }
          : { title: t("done"), description: t("doneHint"), tone: "info", icon: LogOut },
      );
      router.replace("/login");
    },
  });

  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={logout.isPending}
      onClick={() => {
        logout.mutate();
      }}
    >
      {t("submit")}
    </Button>
  );
}
