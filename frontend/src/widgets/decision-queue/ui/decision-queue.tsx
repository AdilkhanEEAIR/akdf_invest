"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  DeadlineBadge,
  STAGE_WARNING_DAYS,
  StatusBadge,
  useBoardQueue,
  type ApplicationListItem,
} from "@/entities/application";
import { useConclusion } from "@/entities/conclusion";
import { localizedName, useSectors } from "@/entities/reference";
import { OverallBadge } from "@/entities/rule-evaluation";
import { Link } from "@/shared/i18n";
import { numberFormat } from "@/shared/lib";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";

const groups = ["waiting", "voted", "decided"] as const;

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
        {item.status === "committee" ? (
          <DeadlineBadge
            dueAt={item.current_stage?.due_at ?? item.decision_due_at}
            now={now}
            warningDays={STAGE_WARNING_DAYS}
          />
        ) : (
          <StatusBadge status={item.status} />
        )}
      </div>
      <p className="text-fg-muted">{item.organization_name ?? "—"}</p>
      {item.voting ? (
        <p className="font-medium text-fg">
          {t("votes", { voted: item.voting.voted, members: item.voting.members })}
        </p>
      ) : null}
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
  const queue = useBoardQueue();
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
  if (groups.every((group) => queue.data[group].length === 0)) {
    return <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} />;
  }
  const sectorName = (id: string | null) => {
    const sector = sectors.data?.find((item) => item.id === id);
    return sector ? localizedName(sector, locale) : "—";
  };

  return (
    <div className="flex flex-col gap-8">
      {groups.map((group) =>
        queue.data[group].length === 0 && group !== "waiting" ? null : (
          <section
            key={group}
            aria-labelledby={`queue-${group}`}
            data-group={group}
            className="flex flex-col gap-3"
          >
            <h2
              id={`queue-${group}`}
              className="flex items-center gap-2 text-lg font-semibold text-fg"
            >
              {t(`groups.${group}`)}
              <span className="min-w-7 rounded-full bg-sunken px-2 py-0.5 text-center text-xs text-fg-muted tabular-nums">
                {queue.data[group].length}
              </span>
            </h2>
            {queue.data[group].length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-field px-4 py-6 text-sm text-fg-muted">
                {t("nothingWaiting")}
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {queue.data[group].map((item) => (
                  <QueueRow
                    key={item.id}
                    item={item}
                    sector={sectorName(item.sector_id)}
                    now={now}
                  />
                ))}
              </ul>
            )}
          </section>
        ),
      )}
    </div>
  );
}
