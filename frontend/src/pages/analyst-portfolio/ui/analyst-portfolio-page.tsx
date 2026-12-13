"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { useSummary } from "@/entities/portfolio-project";
import { PageHeader } from "@/shared/ui";
import { PortfolioDashboard } from "@/widgets/portfolio-dashboard";
import { PortfolioMap } from "@/widgets/portfolio-map";

export function AnalystPortfolioPage() {
  const t = useTranslations("pages.portfolio");
  const summary = useSummary();
  const map = summary.data ? <PortfolioMap regions={summary.data.by_region} /> : null;
  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={t("title")} />
      <PortfolioDashboard
        map={map}
        projectHref={(id) => `/analyst/portfolio/${id}`}
        link={(href, label) => (
          <Link
            href={href}
            className="text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:decoration-current"
          >
            {label}
          </Link>
        )}
      />
    </section>
  );
}
