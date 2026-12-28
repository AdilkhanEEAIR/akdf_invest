"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePortfolioReturns } from "@/entities/project-return";
import { Link } from "@/shared/i18n";
import { numberFormat } from "@/shared/lib";
import { DataTable, QueryState } from "@/shared/ui";

export function ReturnsTable({ cardHref }: { cardHref: string | undefined }) {
  const t = useTranslations("widgets.portfolio-dashboard.returns");
  const locale = useLocale();
  const returns = usePortfolioReturns();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const ratio = numberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const percent = numberFormat(locale, { maximumFractionDigits: 2 });

  return (
    <section aria-labelledby="portfolio-returns" className="flex flex-col gap-4">
      <h2 id="portfolio-returns" className="font-serif text-xl font-semibold text-fg">
        {t("title")}
      </h2>
      <QueryState query={returns}>
        {({ items }) => (
          <DataTable
            caption={t("title")}
            columns={[
              { key: "project", label: t("columns.project") },
              { key: "invested", label: t("columns.invested"), end: true },
              { key: "received", label: t("columns.received"), end: true },
              { key: "moic", label: t("columns.moic"), end: true },
              { key: "irr", label: t("columns.irr"), end: true },
            ]}
            rows={items.map((item) => ({
              key: item.project_id,
              href: cardHref ? `${cardHref}/${item.project_id}?tab=returns` : undefined,
              cells: [
                <span key="title" className="flex flex-wrap items-baseline gap-x-2">
                  {cardHref ? (
                    <Link
                      href={`${cardHref}/${item.project_id}?tab=returns`}
                      className="rounded-sm text-base font-semibold break-words text-fg hover:text-fg-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                  {item.basis === "estimate" ? (
                    <span className="text-sm font-normal text-fg-muted">{t("estimate")}</span>
                  ) : null}
                </span>,
                money.format(item.invested),
                money.format(item.received),
                item.moic === null ? "—" : ratio.format(item.moic),
                item.irr_percent === null ? "—" : `${percent.format(item.irr_percent)}%`,
              ],
            }))}
          />
        )}
      </QueryState>
    </section>
  );
}
