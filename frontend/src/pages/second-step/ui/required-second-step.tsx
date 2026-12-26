"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { fetchCurrentSession, replaceSession } from "@/entities/session";
import { useLogout } from "@/features/logout";
import { SecondStepConnect } from "@/features/second-step";
import { useRouter } from "@/shared/i18n";
import { Button, LoadingState } from "@/shared/ui";

export function RequiredSecondStep({ home }: { home: string }) {
  const t = useTranslations("pages.second-step");
  const router = useRouter();
  const queryClient = useQueryClient();
  const { logout, isPending } = useLogout();
  const [leaving, setLeaving] = useState(false);

  if (leaving) {
    return <LoadingState rows={2} />;
  }
  return (
    <>
      <SecondStepConnect
        onDone={() => {
          setLeaving(true);
          void fetchCurrentSession()
            .then((session) => {
              replaceSession(queryClient, session);
            })
            .finally(() => {
              router.push(home);
            });
        }}
      />
      <Button type="button" variant="outline" loading={isPending} onClick={logout}>
        {t("logout")}
      </Button>
    </>
  );
}
