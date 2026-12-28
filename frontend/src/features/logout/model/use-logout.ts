"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { logoutRequest, replaceSession } from "@/entities/session";
import { usePathname, useRouter } from "@/shared/i18n";
import { useToast } from "@/shared/ui";

type LogoutReason = "asked" | "idle";

const CABINET = /^\/(applicant|analyst|board|expert|admin|profile|second-step)(\/|$)/;

export function useLogout() {
  const t = useTranslations("features.logout");
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const toast = useToast();

  const mutation = useMutation<undefined, Error, LogoutReason>({
    mutationFn: logoutRequest,
    onSettled: (_data, error, reason) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      replaceSession(queryClient, null);
      if (reason === "idle") {
        if (CABINET.test(pathname)) {
          const next = `${pathname}${window.location.search}`;
          router.replace(`/login?${new URLSearchParams({ next, reason }).toString()}`);
        } else {
          toast.show({ title: t("done"), description: t("idle.done"), tone: "info", icon: LogOut });
        }
        return;
      }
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
      mutation.mutate("asked");
    },
    endIdle: () => {
      mutation.mutate("idle");
    },
    isPending: mutation.isPending,
  };
}
