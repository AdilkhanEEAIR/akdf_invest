"use client";

import { useTranslations } from "next-intl";
import { useAdminProfile } from "@/entities/fund-profile";
import { FundProfileForm } from "@/features/fund-profile-edit";
import { ErrorState, LoadingState, PageHeader } from "@/shared/ui";

export function AdminFundProfileView() {
  const t = useTranslations("pages.admin-fund-profile");
  const profile = useAdminProfile();

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("hint")} />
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
