"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePublicPortfolio } from "@/entities/portfolio-project";
import { localizedName, useSectors } from "@/entities/reference";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";
import { PortfolioMap } from "@/widgets/portfolio-map";

export function PublicResultsPage() {
  const t = useTranslations("pages.public-results");
  const locale = useLocale();
  const portfolio = usePublicPortfolio();
  const sectors = useSectors();
  const numbers = new Intl.NumberFormat(locale);

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground">{t("hint")}</p>
      </div>
      {portfolio.isPending ? <LoadingState rows={4} /> : null}
      {portfolio.isError ? (
        <ErrorState
          error={portfolio.error}
          onRetry={() => {
            void portfolio.refetch();
          }}
        />
      ) : null}
      {portfolio.data?.projects_total === 0 ? <EmptyState title={t("empty")} /> : null}
      {portfolio.data && portfolio.data.projects_total > 0 ? (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            {(
              [
                [t("projects"), numbers.format(portfolio.data.projects_total)],
                [t("invested"), `${numbers.format(portfolio.data.invested_amount)} USD`],
                [t("jobs"), numbers.format(portfolio.data.planned_jobs)],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-lg border p-4">
                <dt className="text-muted-foreground text-sm">{label}</dt>
                <dd className="text-2xl font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <section aria-labelledby="public-sectors" className="flex flex-col gap-2">
            <h2 id="public-sectors" className="font-semibold">
              {t("bySector")}
            </h2>
            <ul className="grid gap-1 sm:grid-cols-2">
              {portfolio.data.by_sector.map((item) => {
                const sector = (sectors.data ?? []).find((entry) => entry.id === item.id);
                return (
                  <li key={item.id} className="flex justify-between border-b py-1 text-sm">
                    <span>{sector ? localizedName(sector, locale) : "—"}</span>
                    <span>{t("projectsCount", { count: item.projects })}</span>
                  </li>
                );
              })}
            </ul>
          </section>
          <PortfolioMap regions={portfolio.data.by_region} />
        </>
      ) : null}
    </section>
  );
}
