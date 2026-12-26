import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { PageHeader } from "@/shared/ui";
import { AnalystApplicationsView } from "./analyst-applications-view";
import { WalkInButton } from "./walk-in-button";

export function AnalystApplicationsPage() {
  const t = useTranslations("pages.analyst-applications");

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={t("title")} actions={<WalkInButton />} />
      <Suspense>
        <AnalystApplicationsView />
      </Suspense>
    </section>
  );
}
