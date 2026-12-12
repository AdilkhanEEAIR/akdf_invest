import { getTranslations } from "next-intl/server";
import { ApplicationEditView } from "./application-edit-view";

interface ApplicationEditPageProps {
  params: Promise<{ id: string }>;
}

export async function ApplicationEditPage({ params }: ApplicationEditPageProps) {
  const [{ id }, t] = await Promise.all([params, getTranslations("pages.application-edit")]);

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <ApplicationEditView applicationId={id} />
    </section>
  );
}
