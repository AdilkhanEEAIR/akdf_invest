"use client";

import { useTranslations } from "next-intl";
import { PortfolioDashboard } from "@/widgets/portfolio-dashboard";

export function BoardPortfolioPage() {
  const t = useTranslations("pages.portfolio");
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <PortfolioDashboard />
    </section>
  );
}
