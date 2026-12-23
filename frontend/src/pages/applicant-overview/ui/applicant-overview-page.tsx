import { useTranslations } from "next-intl";
import { PageHeader } from "@/shared/ui";
import { ApplicantOverviewView } from "./applicant-overview-view";

export function ApplicantOverviewPage() {
  const t = useTranslations("pages.applicant-overview");

  return (
    <section className="flex max-w-[70rem] flex-col gap-6">
      <PageHeader title={t("title")} />
      <ApplicantOverviewView />
    </section>
  );
}
