"use client";

import { useLocale, useTranslations } from "next-intl";
import { StageDue, type ApplicationListItem } from "@/entities/application";
import { OverallBadge } from "@/entities/rule-evaluation";
import { Link } from "@/shared/i18n";
import { numberFormat } from "@/shared/lib";
import { initialsOf } from "@/shared/ui";

interface PipelineCardProps {
  item: ApplicationListItem;
  sectorName: string | null;
  now: Date;
}

export function PipelineCard({ item, sectorName, now }: PipelineCardProps) {
  const t = useTranslations("widgets.application-pipeline");
  const locale = useLocale();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const analyst = item.assigned_analyst_name;

  return (
    <article className="group relative flex min-w-0 flex-col gap-2.5 rounded-xl border border-line bg-surface p-3.5 text-sm shadow-xs transition-[box-shadow,border-color] duration-(--duration-fast) ease-out hover:border-line-brand-soft hover:shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <StageDue stage={item.current_stage} decisionDueAt={item.decision_due_at} now={now} />
        <span className="text-xs whitespace-nowrap text-fg-muted tabular-nums">
          {item.number ?? "—"}
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link
          href={`/analyst/applications/${item.id}`}
          className="line-clamp-2 font-semibold break-words text-fg transition-colors duration-(--duration-fast) group-hover:text-fg-brand after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-line-brand"
        >
          {item.title ?? item.number ?? "—"}
        </Link>
        <p className="truncate text-fg-muted">{item.organization_name ?? "—"}</p>
      </div>
      <p className="text-base font-semibold text-fg tabular-nums">
        <span className="sr-only">{t("amount")}: </span>
        {item.requested_amount === null ? "—" : money.format(item.requested_amount)}
      </p>
      <p className="truncate text-xs text-fg-muted">
        <span className="sr-only">{t("sector")}: </span>
        {sectorName ?? "—"}
      </p>
      <div className="flex min-h-7 items-center justify-between gap-2 border-t border-line pt-2.5">
        <OverallBadge overall={item.rule_overall} />
        {analyst ? (
          <span
            title={analyst}
            className="relative z-10 ml-auto grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-fg-brand"
          >
            <span aria-hidden="true">{initialsOf(analyst)}</span>
            <span className="sr-only">
              {t("analyst")}: {analyst}
            </span>
          </span>
        ) : (
          <span className="ml-auto text-xs text-fg-muted">
            <span className="sr-only">{t("analyst")}: </span>
            {t("free")}
          </span>
        )}
      </div>
    </article>
  );
}
