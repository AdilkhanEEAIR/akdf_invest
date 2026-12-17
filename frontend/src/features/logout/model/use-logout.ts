"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { logoutRequest, replaceSession } from "@/entities/session";
import { useRouter } from "@/shared/i18n";
import { useToast } from "@/shared/ui";

export function useLogout() {
  const t = useTranslations("features.logout");
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation({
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

  return {
    logout: () => {
      mutation.mutate();
    },
    isPending: mutation.isPending,
  };
}
