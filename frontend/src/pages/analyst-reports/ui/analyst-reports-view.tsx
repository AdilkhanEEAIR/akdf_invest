"use client";

import { useTranslations } from "next-intl";
import { useApplication } from "@/entities/application";
import { Breadcrumbs, PageHeader } from "@/shared/ui";
import { ReportsPanel } from "@/widgets/reports-panel";

export function AnalystReportsView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.analyst-reports");
  const application = useApplication(applicationId);
  const number = application.data?.number ?? "";
  const title = application.data?.title ?? "";

  return (
    <div className="flex max-w-[70rem] flex-col gap-6">
      <PageHeader
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: t("board"), href: "/analyst/pipeline" },
              { label: number || t("card"), href: `/analyst/applications/${applicationId}` },
            ]}
            current={t("crumb")}
          />
        }
        title={t("title")}
        description={title || undefined}
      />
      <ReportsPanel applicationId={applicationId} canGenerate />
    </div>
  );
}
