import { useTranslations } from "next-intl";
import { CompanyEditForm } from "@/features/company-edit";
import { PageHeader } from "@/shared/ui";

export function CompanyProfilePage() {
  const t = useTranslations("pages.company-profile");

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("lead")} />
      <CompanyEditForm mode="profile" />
    </section>
  );
}
