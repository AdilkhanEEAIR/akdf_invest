import { useTranslations } from "next-intl";
import { CompanyEditForm } from "@/features/company-edit";

export function CompanyProfilePage() {
  const t = useTranslations("pages.company-profile");

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("lead")}</p>
      </header>
      <CompanyEditForm mode="profile" />
    </section>
  );
}
