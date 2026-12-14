"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Application } from "@/entities/application";
import { localizedName, useRegions, useSectors } from "@/entities/reference";
import { formatters } from "./format";

export function ApplicationSummary({ application }: { application: Application }) {
  const t = useTranslations("widgets.application-card.summary");
  const locale = useLocale();
  const sectors = useSectors();
  const regions = useRegions();
  const format = formatters(locale);
  const sector = sectors.data?.find((item) => item.id === application.sector_id);
  const region = regions.data?.find((item) => item.id === application.project_region_id);
  const total = application.total_project_cost;
  const requested = application.requested_amount;
  const share = total && requested !== null ? (requested / total) * 100 : null;
  const facts = [
    ["sector", sector ? localizedName(sector, locale) : "—"],
    ["region", region ? localizedName(region, locale) : "—"],
    ["requested", format.money(requested)],
    ["cost", format.money(total)],
    ["share", share === null ? "—" : `${format.number(Math.round(share * 100) / 100)}%`],
    ["term", format.number(application.investment_term_months)],
    ["jobs", format.number(application.new_jobs_count)],
    ["submitted", format.date(application.submitted_at)],
    ["due", format.date(application.decision_due_at)],
  ] as const;

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid gap-px overflow-hidden rounded-xl border-2 border-line-card bg-line shadow-xs @min-[40rem]:grid-cols-3">
        {facts.map(([key, value]) => (
          <div key={key} className="flex flex-col-reverse gap-1 bg-surface p-4">
            <dt className="text-sm text-fg-muted">{t(key)}</dt>
            <dd className="text-lg font-semibold text-fg tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 @min-[64rem]:grid-cols-2">
        <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
            {t("description")}
          </h2>
          <p className="text-sm leading-relaxed whitespace-pre-line text-fg">
            {application.description ?? "—"}
          </p>
        </section>
        <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
            {t("goals")}
          </h2>
          <p className="text-sm leading-relaxed whitespace-pre-line text-fg">
            {application.goals ?? "—"}
          </p>
        </section>
      </div>
    </div>
  );
}
