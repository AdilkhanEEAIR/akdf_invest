"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { logoutRequest, sessionKeys } from "@/entities/session";
import { useRouter } from "@/shared/i18n";
import { Button } from "@/shared/ui";

export function LogoutButton() {
  const t = useTranslations("features.logout");
  const router = useRouter();
  const queryClient = useQueryClient();

  const logout = useMutation({
    mutationFn: logoutRequest,
    onSettled: () => {
      queryClient.clear();
      queryClient.setQueryData(sessionKeys.current(), null);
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
