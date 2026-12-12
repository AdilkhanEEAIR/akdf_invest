"use client";

import { useTranslations } from "next-intl";
import { useApplication } from "@/entities/application";
import { Link } from "@/shared/i18n";
import { ReportsPanel } from "@/widgets/reports-panel";

export function AnalystReportsView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.analyst-reports");
  const application = useApplication(applicationId);
  const number = application.data?.number ?? "";
  const title = application.data?.title ?? "";

  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/analyst/applications/${applicationId}`}
        className="text-muted-foreground w-fit text-sm underline-offset-4 hover:underline"
      >
        {t("back")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("title", { number, title })}</h1>
      <ReportsPanel applicationId={applicationId} canGenerate />
    </div>
  );
}
