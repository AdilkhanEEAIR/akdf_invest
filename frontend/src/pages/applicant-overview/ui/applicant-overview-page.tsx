import { useTranslations } from "next-intl";
import { EmptyState } from "@/shared/ui";

export function ApplicantOverviewPage() {
  const t = useTranslations("pages.applicant-overview");

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} />
    </section>
  );
}
