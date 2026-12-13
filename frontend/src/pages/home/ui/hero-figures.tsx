"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useFundConditions } from "@/entities/fund-profile";
import { usePublicPortfolio } from "@/entities/portfolio-project";
import { cn } from "@/shared/lib";

export function HeroFigures() {
  const t = useTranslations("pages.home.figures");
  const format = useFormatter();
  const locale = useLocale();
  const portfolio = usePublicPortfolio();
  const conditions = useFundConditions(locale);

  if (portfolio.isError) {
    return null;
  }

  const priority = conditions.data?.parameters.priority_sector_codes;
  const currency = conditions.data?.currency ?? "USD";
  const data = portfolio.data;
  const figures = [
    { key: "projects", value: data ? format.number(data.projects_total) : null },
    {
      key: "invested",
      value: data
        ? format.number(data.invested_amount, {
            style: "currency",
            currency,
            notation: "compact",
            maximumFractionDigits: 1,
          })
        : null,
    },
    { key: "jobs", value: data ? format.number(data.planned_jobs) : null },
    { key: "sectors", value: Array.isArray(priority) ? format.number(priority.length) : null },
  ] as const;

  return (
    <dl
      aria-label={t("label")}
      className="grid grid-cols-2 gap-y-6 border-t border-fg-on-inverse-muted/30 pt-6 lg:grid-cols-4"
    >
      {figures.map((figure, index) => (
        <div
          key={figure.key}
          className={cn(
            "flex flex-col-reverse gap-1 pr-6",
            index > 0 && "border-fg-on-inverse-muted/30 lg:border-l lg:pl-7",
          )}
        >
          <dt className="text-sm text-fg-on-inverse-muted">{t(figure.key)}</dt>
          <dd className="font-serif text-4xl font-semibold text-fg-on-inverse tabular-nums">
            {figure.value ?? "–"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
