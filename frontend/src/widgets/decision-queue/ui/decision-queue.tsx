"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { DeadlineBadge, useApplications, type ApplicationListItem } from "@/entities/application";
import { useConclusion } from "@/entities/conclusion";
import { localizedName, useSectors } from "@/entities/reference";
import { OverallBadge } from "@/entities/rule-evaluation";
import { Link } from "@/shared/i18n";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";

const QUEUE_QUERY = { status: "committee", sort: "decision_due_at", page_size: 50 };

function Recommendation({ applicationId }: { applicationId: string }) {
  const t = useTranslations("entities.conclusion.recommendations");
  const conclusion = useConclusion(applicationId);
  return <>{conclusion.data ? t(conclusion.data.recommendation) : "—"}</>;
}

function QueueRow({ item, sector, now }: { item: ApplicationListItem; sector: string; now: Date }) {
  const t = useTranslations("widgets.decision-queue");
  const locale = useLocale();
  const money = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  return (
    <li className="flex flex-col gap-2 rounded-lg border p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/board/applications/${item.id}`}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {item.number ?? "—"} · {item.title ?? "—"}
        </Link>
        <DeadlineBadge dueAt={item.decision_due_at} now={now} />
      </div>
      <p className="text-muted-foreground">{item.organization_name ?? "—"}</p>
      <dl className="grid gap-1 sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">{t("amount")}</dt>
          <dd>{item.requested_amount === null ? "—" : money.format(item.requested_amount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t("sector")}</dt>
          <dd>{sector}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t("recommendation")}</dt>
          <dd>
            <Recommendation applicationId={item.id} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t("rules")}</dt>
          <dd>
            <OverallBadge overall={item.rule_overall} />
          </dd>
        </div>
      </dl>
    </li>
  );
}

export function DecisionQueue() {
  const t = useTranslations("widgets.decision-queue");
  const locale = useLocale();
  const queue = useApplications(QUEUE_QUERY);
  const sectors = useSectors();
  const [now] = useState(() => new Date());

  if (queue.isPending) {
    return <LoadingState rows={4} />;
  }
  if (queue.isError) {
    return (
      <ErrorState
        error={queue.error}
        onRetry={() => {
          void queue.refetch();
        }}
      />
    );
  }
  if (queue.data.items.length === 0) {
    return <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} />;
  }
  const sectorName = (id: string | null) => {
    const sector = sectors.data?.find((item) => item.id === id);
    return sector ? localizedName(sector, locale) : "—";
  };

  return (
    <ul className="flex flex-col gap-3">
      {queue.data.items.map((item) => (
        <QueueRow key={item.id} item={item} sector={sectorName(item.sector_id)} now={now} />
      ))}
    </ul>
  );
}
