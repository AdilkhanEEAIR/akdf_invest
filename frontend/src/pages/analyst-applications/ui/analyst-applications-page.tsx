import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { AnalystApplicationsView } from "./analyst-applications-view";

export function AnalystApplicationsPage() {
  const t = useTranslations("pages.analyst-applications");

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense>
        <AnalystApplicationsView />
      </Suspense>
    </section>
  );
}
