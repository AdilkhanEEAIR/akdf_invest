"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePublicPortfolio } from "@/entities/portfolio-project";
import { localizedName, useSectors } from "@/entities/reference";
import { cn, numberFormat } from "@/shared/lib";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";
import { PortfolioMap } from "@/widgets/portfolio-map";

export function PublicResultsPage() {
  const t = useTranslations("pages.public-results");
  const locale = useLocale();
  const portfolio = usePublicPortfolio();
  const sectors = useSectors();
  const numbers = numberFormat(locale);
  const maxSector = Math.max(1, ...(portfolio.data?.by_sector ?? []).map((item) => item.projects));

  return (
    <main>
      <section className="bg-inverse text-fg-on-inverse">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 pt-14 pb-24 @min-[40rem]:px-6">
          <h1 className="font-serif text-4xl font-semibold tracking-tight @min-[40rem]:text-5xl">
            {t("title")}
          </h1>
          <p className="max-w-2xl text-lg text-fg-on-inverse-muted">{t("hint")}</p>
        </div>
      </section>
      <div className="mx-auto -mt-14 flex w-full max-w-7xl flex-col gap-8 px-4 pb-20 @min-[40rem]:px-6">
        {portfolio.isPending ? (
          <div className="rounded-xl bg-surface p-6 shadow-md">
            <LoadingState rows={4} />
          </div>
        ) : null}
        {portfolio.isError ? (
          <ErrorState
            error={portfolio.error}
            className="bg-surface"
            onRetry={() => {
              void portfolio.refetch();
            }}
          />
        ) : null}
        {portfolio.data?.projects_total === 0 ? (
          <EmptyState title={t("empty")} className="bg-surface" />
        ) : null}
        {portfolio.data && portfolio.data.projects_total > 0 ? (
          <>
            <dl className="grid overflow-hidden rounded-xl border-2 border-line-card bg-surface shadow-md @min-[40rem]:grid-cols-3">
              {(
                [
                  [t("projects"), numbers.format(portfolio.data.projects_total)],
                  [t("invested"), `${numbers.format(portfolio.data.invested_amount)} USD`],
                  [t("jobs"), numbers.format(portfolio.data.planned_jobs)],
                ] as const
              ).map(([label, value], index) => (
                <div
                  key={label}
                  className={cn(
                    "flex flex-col-reverse gap-1 p-6",
                    index > 0 &&
                      "border-t border-line @min-[40rem]:border-t-0 @min-[40rem]:border-l",
                  )}
                >
                  <dt className="text-sm text-fg-muted">{label}</dt>
                  <dd className="font-serif text-4xl font-semibold text-fg-brand tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="grid gap-8 @min-[64rem]:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
              <section
                aria-labelledby="public-sectors"
                className="flex flex-col gap-4 rounded-xl border-2 border-line-card bg-surface p-6 shadow-sm"
              >
                <h2 id="public-sectors" className="text-lg font-semibold text-fg">
                  {t("bySector")}
                </h2>
                <ul className="flex flex-col gap-5">
                  {portfolio.data.by_sector.map((item, index) => {
                    const sector = (sectors.data ?? []).find((entry) => entry.id === item.id);
                    return (
                      <li key={item.id} className="flex flex-col gap-1.5">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="text-fg">
                            {sector ? localizedName(sector, locale) : "–"}
                          </span>
                          <span className="font-medium whitespace-nowrap text-fg tabular-nums">
                            {t("projectsCount", { count: item.projects })}
                          </span>
                        </div>
                        <div aria-hidden="true" className="sector-bar-track">
                          <div
                            className="sector-bar-fill"
                            style={{
                              width: `${String((item.projects / maxSector) * 100)}%`,
                              animationDelay: `${String(index * 80)}ms`,
                            }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
              <div className="rounded-xl border-2 border-line-card bg-surface p-6 shadow-sm">
                <PortfolioMap regions={portfolio.data.by_region} />
              </div>
            </div>
          </>
        ) : null}
      </div>
    </main>
  );
}
