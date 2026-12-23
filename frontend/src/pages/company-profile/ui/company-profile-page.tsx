import { useTranslations } from "next-intl";
import { CompanyEditForm } from "@/features/company-edit";
import { PageHeader } from "@/shared/ui";

export function CompanyProfilePage() {
  const t = useTranslations("pages.company-profile");

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("lead")} />
      <div className="max-w-[47.5rem] rounded-xl border-2 border-line-card bg-surface p-6 shadow-xs">
        <CompanyEditForm mode="profile" />
      </div>
    </section>
  );
}
