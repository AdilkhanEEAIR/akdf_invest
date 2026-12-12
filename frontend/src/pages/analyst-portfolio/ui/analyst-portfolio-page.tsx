"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { PortfolioDashboard } from "@/widgets/portfolio-dashboard";

export function AnalystPortfolioPage() {
  const t = useTranslations("pages.portfolio");
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <PortfolioDashboard
        projectHref={(id) => `/analyst/portfolio/${id}`}
        link={(href, label) => (
          <Link href={href} className="text-primary underline-offset-4 hover:underline">
            {label}
          </Link>
        )}
      />
    </section>
  );
}
