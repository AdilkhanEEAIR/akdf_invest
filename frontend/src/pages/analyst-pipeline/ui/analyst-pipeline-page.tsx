import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { PageHeader } from "@/shared/ui";
import { AnalystPipelineView } from "./analyst-pipeline-view";

export function AnalystPipelinePage() {
  const t = useTranslations("pages.analyst-pipeline");

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={t("title")} />
      <Suspense>
        <AnalystPipelineView />
      </Suspense>
    </section>
  );
}
