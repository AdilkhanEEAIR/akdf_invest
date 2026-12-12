"use client";

import { useLocale, useTranslations } from "next-intl";
import { DeadlineBadge, type ApplicationListItem } from "@/entities/application";
import { OverallBadge } from "@/entities/rule-evaluation";
import { Link } from "@/shared/i18n";

interface PipelineCardProps {
  item: ApplicationListItem;
  sectorName: string | null;
  now: Date;
}

export function PipelineCard({ item, sectorName, now }: PipelineCardProps) {
  const t = useTranslations("widgets.application-pipeline");
  const locale = useLocale();
  const money = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  return (
    <article className="flex flex-col gap-2 rounded-lg border bg-card p-3 text-sm shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <Link
          href={`/analyst/applications/${item.id}`}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {item.number ?? "—"}
        </Link>
        <DeadlineBadge dueAt={item.decision_due_at} now={now} />
      </div>
      <p className="font-medium">{item.organization_name ?? "—"}</p>
      <p className="text-muted-foreground">{item.title ?? "—"}</p>
      <dl className="grid grid-cols-2 gap-1 text-xs">
        <dt className="text-muted-foreground">{t("amount")}</dt>
        <dd>{item.requested_amount === null ? "—" : money.format(item.requested_amount)}</dd>
        <dt className="text-muted-foreground">{t("sector")}</dt>
        <dd>{sectorName ?? "—"}</dd>
        <dt className="text-muted-foreground">{t("analyst")}</dt>
        <dd>{item.assigned_analyst_name ?? t("unassigned")}</dd>
      </dl>
      <OverallBadge overall={item.rule_overall} />
    </article>
  );
}
