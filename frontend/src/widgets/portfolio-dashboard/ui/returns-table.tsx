"use client";

import { TrendingUp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePortfolioReturns } from "@/entities/project-return";
import { Link } from "@/shared/i18n";
import { numberFormat } from "@/shared/lib";
import { FactTable, Panel, QueryState } from "@/shared/ui";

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
    <Panel id="portfolio-returns" title={t("title")} icon={TrendingUp}>
      <QueryState query={returns}>
        {({ items }) => (
          <FactTable
            caption={t("title")}
            columns={[
              { title: t("columns.project") },
              { title: t("columns.invested"), number: true },
              { title: t("columns.received"), number: true },
              { title: t("columns.moic"), number: true },
              { title: t("columns.irr"), number: true },
            ]}
            rows={items.map((item) => ({
              key: item.project_id,
              cells: [
                <span key="title" className="flex flex-wrap items-baseline gap-x-2">
                  {cardHref ? (
                    <Link
                      href={`${cardHref}/${item.project_id}?tab=returns`}
                      className="rounded-sm break-words text-fg-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                  {item.basis === "estimate" ? (
                    <span className="text-xs font-normal text-fg-muted">{t("estimate")}</span>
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
    </Panel>
  );
}
