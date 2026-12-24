"use client";

import { useTranslations } from "next-intl";
import { useSummary } from "@/entities/portfolio-project";
import { PageHeader } from "@/shared/ui";
import { PortfolioDashboard } from "@/widgets/portfolio-dashboard";
import { PortfolioMap } from "@/widgets/portfolio-map";

export function AnalystPortfolioPage() {
  const t = useTranslations("pages.portfolio");
  const summary = useSummary();
  const map = summary.data ? <PortfolioMap heading="h2" regions={summary.data.by_region} /> : null;
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={t("title")} />
      <PortfolioDashboard map={map} cardHref="/analyst/portfolio" />
    </section>
  );
}
