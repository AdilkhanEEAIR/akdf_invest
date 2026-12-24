"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useAdminProfile } from "@/entities/fund-profile";
import {
  FundProfileForm,
  isProfileSection,
  type ProfileSection,
} from "@/features/fund-profile-edit";
import { usePathname, useRouter } from "@/shared/i18n";
import { ErrorState, LoadingState, PageHeader } from "@/shared/ui";

export function AdminFundProfileView() {
  const t = useTranslations("pages.admin-fund-profile");
  const profile = useAdminProfile();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const value = searchParams?.get("section") ?? null;
  const section: ProfileSection = isProfileSection(value) ? value : "conditions";

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={profile.data ? t("lead", { version: profile.data.version }) : t("hint")}
      />
      {profile.isPending ? <LoadingState rows={8} /> : null}
      {profile.isError ? (
        <ErrorState
          error={profile.error}
          onRetry={() => {
            void profile.refetch();
          }}
        />
      ) : null}
      {profile.data ? (
        <FundProfileForm
          profile={profile.data}
          section={section}
          onSectionChange={(next) => {
            router.replace(`${pathname}?section=${next}`, { scroll: false });
          }}
        />
      ) : null}
    </section>
  );
}
