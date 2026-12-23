import { getTranslations } from "next-intl/server";
import { Breadcrumbs, PageHeader } from "@/shared/ui";
import { ApplicationEditView } from "./application-edit-view";

interface ApplicationEditPageProps {
  params: Promise<{ id: string }>;
}

export async function ApplicationEditPage({ params }: ApplicationEditPageProps) {
  const [{ id }, t] = await Promise.all([params, getTranslations("pages.application-edit")]);

  return (
    <section className="flex max-w-[70rem] flex-col gap-6">
      <PageHeader
        breadcrumbs={
          <Breadcrumbs items={[{ label: t("back"), href: "/applicant" }]} current={t("crumb")} />
        }
        title={t("title")}
      />
      <ApplicationEditView applicationId={id} />
    </section>
  );
}
