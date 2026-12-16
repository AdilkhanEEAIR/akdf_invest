"use client";

import { ArrowUpRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useFundConditions } from "@/entities/fund-profile";
import { usePublicPortfolio } from "@/entities/portfolio-project";
import { Link } from "@/shared/i18n";
import { numberFormat } from "@/shared/lib";

export function HeroFigures() {
  const t = useTranslations("pages.home.figures");
  const locale = useLocale();
  const portfolio = usePublicPortfolio();
  const conditions = useFundConditions(locale);

  if (portfolio.isError) {
    return null;
  }

  const priority = conditions.data?.parameters.priority_sector_codes;
  const currency = conditions.data?.currency ?? "USD";
  const data = portfolio.data;
  const count = numberFormat(locale);
  const money = numberFormat(locale, {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  });
  const figures = [
    {
      key: "projects",
      href: "/results",
      value: data ? count.format(data.projects_total) : null,
    },
    {
      key: "invested",
      href: "/results",
      value: data ? money.format(data.invested_amount) : null,
    },
    { key: "jobs", href: "/results", value: data ? count.format(data.planned_jobs) : null },
    {
      key: "sectors",
      href: { pathname: "/", hash: "sectors" },
      value: Array.isArray(priority) ? count.format(priority.length) : null,
    },
  ] as const;

  return (
    <ul aria-label={t("label")} className="grid grid-cols-2 gap-3 @min-[64rem]:grid-cols-4">
      {figures.map((figure) => (
        <li key={figure.key}>
          <Link
            href={figure.href}
            className="group flex h-full min-h-36 flex-col justify-between gap-6 rounded-2xl border border-fg-on-inverse/15 bg-fg-on-inverse/[0.04] p-5 transition-[background-color,border-color,scale] duration-(--duration-base) ease-out hover:border-fg-on-inverse/30 hover:bg-fg-on-inverse/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg-highlight active:scale-[0.99] motion-reduce:active:scale-100"
          >
            <span className="flex items-start justify-between gap-3 text-xs font-semibold tracking-[0.08em] text-fg-on-inverse-muted uppercase">
              {t(figure.key)}
              <ArrowUpRight
                aria-hidden="true"
                className="size-4 shrink-0 text-fg-highlight transition-transform duration-(--duration-base) ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-hover:translate-y-0"
              />
            </span>
            <span className="font-serif text-3xl font-semibold text-fg-on-inverse tabular-nums @min-[30rem]:text-4xl @min-[64rem]:text-5xl">
              {figure.value ?? "–"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
