"use client";

import { useTranslations } from "next-intl";
import { useSummary } from "@/entities/portfolio-project";
import { PortfolioDashboard } from "@/widgets/portfolio-dashboard";
import { PortfolioMap } from "@/widgets/portfolio-map";

export function BoardPortfolioPage() {
  const t = useTranslations("pages.portfolio");
  const summary = useSummary();
  const map = summary.data ? <PortfolioMap regions={summary.data.by_region} /> : null;
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <PortfolioDashboard map={map} />
    </section>
  );
}
