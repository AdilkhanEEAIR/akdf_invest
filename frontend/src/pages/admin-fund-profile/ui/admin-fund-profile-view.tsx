"use client";

import { useTranslations } from "next-intl";
import { useAdminProfile } from "@/entities/fund-profile";
import { FundProfileForm } from "@/features/fund-profile-edit";
import { ErrorState, LoadingState } from "@/shared/ui";

export function AdminFundProfileView() {
  const t = useTranslations("pages.admin-fund-profile");
  const profile = useAdminProfile();

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("hint")}</p>
      </div>
      {profile.isPending ? <LoadingState rows={8} /> : null}
      {profile.isError ? (
        <ErrorState
          error={profile.error}
          onRetry={() => {
            void profile.refetch();
          }}
        />
      ) : null}
      {profile.data ? <FundProfileForm profile={profile.data} /> : null}
    </section>
  );
}
