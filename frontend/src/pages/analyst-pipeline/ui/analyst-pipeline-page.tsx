import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { AnalystPipelineView } from "./analyst-pipeline-view";

export function AnalystPipelinePage() {
  const t = useTranslations("pages.analyst-pipeline");

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <Suspense>
        <AnalystPipelineView />
      </Suspense>
    </section>
  );
}
