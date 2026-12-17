"use client";

import { Clock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { DeadlineBadge, useApplications, type ApplicationListItem } from "@/entities/application";
import { useConclusion } from "@/entities/conclusion";
import { localizedName, useSectors } from "@/entities/reference";
import { OverallBadge } from "@/entities/rule-evaluation";
import { Link } from "@/shared/i18n";
import { cn, numberFormat } from "@/shared/lib";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";

const QUEUE_QUERY = { status: "committee", sort: "decision_due_at", page_size: 50 };
const URGENT_DAYS = 7;

function Recommendation({ applicationId }: { applicationId: string }) {
  const t = useTranslations("entities.conclusion.recommendations");
  const conclusion = useConclusion(applicationId);
  return <>{conclusion.data ? t(conclusion.data.recommendation) : "—"}</>;
}

function QueueRow({ item, sector, now }: { item: ApplicationListItem; sector: string; now: Date }) {
  const t = useTranslations("widgets.decision-queue");
  const locale = useLocale();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  return (
    <li className="group relative flex flex-col gap-3 rounded-xl border-2 border-line-card bg-surface p-5 text-sm shadow-xs transition-[box-shadow,border-color] duration-(--duration-fast) ease-out hover:border-line-brand-soft hover:shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Link
          href={`/board/applications/${item.id}`}
          className="text-base font-semibold text-fg after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-line-brand"
        >
          {item.number ?? "—"} · {item.title ?? "—"}
        </Link>
        <DeadlineBadge dueAt={item.decision_due_at} now={now} />
      </div>
      <p className="text-fg-muted">{item.organization_name ?? "—"}</p>
      <dl className="grid gap-3 border-t border-line pt-3 @min-[40rem]:grid-cols-4">
        <div>
          <dt className="text-xs text-fg-muted">{t("amount")}</dt>
          <dd>{item.requested_amount === null ? "—" : money.format(item.requested_amount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-muted">{t("sector")}</dt>
          <dd>{sector}</dd>
        </div>
        <div>
          <dt className="text-xs text-fg-muted">{t("recommendation")}</dt>
          <dd>
            <Recommendation applicationId={item.id} />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-fg-muted">{t("rules")}</dt>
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

  const soon = now.getTime() + URGENT_DAYS * 24 * 60 * 60 * 1000;
  const isUrgent = (item: ApplicationListItem) =>
    item.decision_due_at !== null && new Date(item.decision_due_at).getTime() <= soon;
  const groups = [
    { id: "urgent", items: queue.data.items.filter(isUrgent) },
    { id: "later", items: queue.data.items.filter((item) => !isUrgent(item)) },
  ] as const;
  const bothGroups = groups.every((group) => group.items.length > 0);

  return (
    <div className="flex flex-col gap-8">
      {groups.map((group) =>
        group.items.length === 0 ? null : (
          <section
            key={group.id}
            aria-labelledby={`queue-${group.id}`}
            data-group={group.id}
            className={cn(
              "flex flex-col gap-3",
              group.id === "urgent" && "rounded-2xl bg-warning-soft p-4",
            )}
          >
            <h2
              id={`queue-${group.id}`}
              className={cn(
                "flex items-center gap-2 text-sm font-semibold",
                group.id === "urgent" ? "text-fg-warning" : "text-fg-muted",
                group.id === "later" && !bothGroups && "sr-only",
              )}
            >
              {group.id === "urgent" ? <Clock aria-hidden="true" className="size-4" /> : null}
              {t(group.id)}
            </h2>
            <ul className="flex flex-col gap-3">
              {group.items.map((item) => (
                <QueueRow key={item.id} item={item} sector={sectorName(item.sector_id)} now={now} />
              ))}
            </ul>
          </section>
        ),
      )}
    </div>
  );
}
