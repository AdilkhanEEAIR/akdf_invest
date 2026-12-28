"use client";

import { useLocale, useTranslations } from "next-intl";
import { StageDue, TermLine, type ApplicationListItem } from "@/entities/application";
import { OverallBadge } from "@/entities/rule-evaluation";
import { Link } from "@/shared/i18n";
import { cn, numberFormat } from "@/shared/lib";
import { coverLinkClass, initialsOf, liftClass, riseStyle, surfaceClass } from "@/shared/ui";

interface PipelineCardProps {
  item: ApplicationListItem;
  sectorName: string | null;
  now: Date;
  index: number;
}

export function PipelineCard({ item, sectorName, now, index }: PipelineCardProps) {
  const t = useTranslations("widgets.application-pipeline");
  const locale = useLocale();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const analyst = item.assigned_analyst_name;
  const stage = item.current_stage;

  return (
    <article
      className={cn(
        surfaceClass,
        liftClass,
        "rise relative flex min-w-0 flex-col gap-4 p-4 text-sm",
      )}
      style={riseStyle(index)}
    >
      <div className="flex min-h-6 items-center justify-between gap-2 text-fg-muted">
        <span className="tabular-nums">{item.number ?? "—"}</span>
        {analyst ? (
          <span title={analyst} className="relative z-10 text-xs font-semibold text-fg">
            <span aria-hidden="true">{initialsOf(analyst)}</span>
            <span className="sr-only">
              {t("analyst")}: {analyst}
            </span>
          </span>
        ) : (
          <span className="text-xs font-semibold text-fg-brand">
            <span className="sr-only">{t("analyst")}: </span>
            {t("free")}
          </span>
        )}
      </div>
      <div className="flex min-h-18 min-w-0 flex-col gap-0.5">
        <Link
          href={`/analyst/applications/${item.id}`}
          className={cn(
            coverLinkClass,
            "line-clamp-2 text-base leading-6 font-semibold break-words text-fg",
          )}
        >
          {item.title ?? item.number ?? "—"}
        </Link>
        <p className="truncate text-fg-muted">{item.organization_name ?? "—"}</p>
      </div>
      <div className="flex min-w-0 flex-col">
        <p className="font-serif text-xl font-semibold text-fg tabular-nums">
          <span className="sr-only">{t("amount")}: </span>
          {item.requested_amount === null ? "—" : money.format(item.requested_amount)}
        </p>
        <p className="truncate text-fg-muted">
          <span className="sr-only">{t("sector")}: </span>
          {sectorName ?? "—"}
        </p>
      </div>
      <div className="mt-auto flex flex-col gap-2">
        <TermLine
          startedAt={stage?.started_at}
          dueAt={stage?.due_at}
          now={now}
          overdue={stage?.is_overdue === true}
          paused={stage?.is_paused === true}
          order={index}
        />
        <div className="min-h-5">
          <StageDue stage={stage} decisionDueAt={item.decision_due_at} now={now} />
        </div>
        <OverallBadge overall={item.rule_overall} />
      </div>
    </article>
  );
}
