"use client";

import { CirclePause } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  DEADLINE_WARNING_DAYS,
  DeadlineBadge,
  STAGE_WARNING_DAYS,
  type ApplicationListItem,
} from "@/entities/application";
import { OverallBadge } from "@/entities/rule-evaluation";
import { Link } from "@/shared/i18n";
import { numberFormat } from "@/shared/lib";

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
  const stage = item.current_stage;

  return (
    <article className="group relative flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4 text-sm shadow-xs transition-[box-shadow,border-color] duration-(--duration-fast) ease-out hover:border-line-brand-soft hover:shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <Link
          href={`/analyst/applications/${item.id}`}
          className="text-xs font-semibold tracking-wide whitespace-nowrap text-fg-brand tabular-nums after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-line-brand"
        >
          {item.number ?? "—"}
        </Link>
        {stage?.is_paused ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-soft py-0.5 pr-2.5 pl-2 text-xs font-medium whitespace-nowrap text-fg-warning">
            <CirclePause aria-hidden="true" className="size-3.5 shrink-0" />
            {t("waiting")}
          </span>
        ) : (
          <DeadlineBadge
            dueAt={stage?.due_at ?? item.decision_due_at}
            now={now}
            warningDays={stage?.due_at ? STAGE_WARNING_DAYS : DEADLINE_WARNING_DAYS}
          />
        )}
      </div>
      <div className="flex flex-col gap-0.5">
        <p className="font-semibold break-words text-fg">{item.organization_name ?? "—"}</p>
        <p className="line-clamp-2 text-fg-muted">{item.title ?? "—"}</p>
      </div>
      <p className="text-lg font-semibold text-fg tabular-nums">
        <span className="sr-only">{t("amount")}: </span>
        {item.requested_amount === null ? "—" : money.format(item.requested_amount)}
      </p>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
        <dt className="text-fg-muted">{t("sector")}</dt>
        <dd className="hyphens-auto text-fg [overflow-wrap:anywhere]">{sectorName ?? "—"}</dd>
        <dt className="text-fg-muted">{t("analyst")}</dt>
        <dd className="text-fg [overflow-wrap:anywhere]">
          {item.assigned_analyst_name ?? t("unassigned")}
        </dd>
      </dl>
      <div className="border-t border-line pt-3">
        <OverallBadge overall={item.rule_overall} />
      </div>
    </article>
  );
}
