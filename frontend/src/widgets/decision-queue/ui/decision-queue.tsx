"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  StageDue,
  StatusBadge,
  useBoardQueue,
  type ApplicationListItem,
} from "@/entities/application";
import { useConclusion } from "@/entities/conclusion";
import { localizedName, useSectors } from "@/entities/reference";
import { useRiskScore } from "@/entities/risk-score";
import { OverallBadge } from "@/entities/rule-evaluation";
import { Link } from "@/shared/i18n";
import { cn, numberFormat } from "@/shared/lib";
import { buttonVariants, EmptyState, ErrorState, Skeleton } from "@/shared/ui";

const titleLink =
  "rounded font-semibold break-words text-fg underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:text-fg-brand hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand";

function Recommendation({ applicationId }: { applicationId: string }) {
  const t = useTranslations("widgets.decision-queue.analyst");
  const conclusion = useConclusion(applicationId);
  return <>{t(conclusion.data ? conclusion.data.recommendation : "none")}</>;
}

function Risk({ applicationId }: { applicationId: string }) {
  const t = useTranslations("widgets.decision-queue.risk");
  const locale = useLocale();
  const risk = useRiskScore(applicationId);
  const percent = numberFormat(locale, { maximumFractionDigits: 0 });

  if (!risk.data) {
    return <span className="text-fg-muted">{t("none")}</span>;
  }
  return (
    <span
      data-band={risk.data.band}
      className={cn(
        risk.data.band === "high" && "font-medium text-fg-danger",
        risk.data.band === "medium" && "text-fg-warning",
        risk.data.band === "low" && "text-fg",
      )}
    >
      {t(risk.data.band, { percent: percent.format(risk.data.score * 100) })}
    </span>
  );
}

interface QueueRowProps {
  item: ApplicationListItem;
  sector: string | null;
  now: Date;
  primary: boolean;
  waiting: boolean;
}

function QueueRow({ item, sector, now, primary, waiting }: QueueRowProps) {
  const t = useTranslations("widgets.decision-queue");
  const locale = useLocale();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const href = `/board/applications/${item.id}`;
  const title = item.title ?? item.number ?? "—";

  return (
    <li className="grid gap-x-6 gap-y-3 border-t border-line py-4 text-sm @min-[48rem]:grid-cols-[8.5rem_minmax(0,1fr)_13rem_auto] @min-[48rem]:items-start">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 @min-[48rem]:flex-col @min-[48rem]:items-start">
        <p className="text-lg font-semibold text-fg tabular-nums">
          <span className="sr-only">{t("amount")}: </span>
          {item.requested_amount === null ? "—" : money.format(item.requested_amount)}
        </p>
        <StageDue stage={item.current_stage} decisionDueAt={item.decision_due_at} now={now} />
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link href={href} className={cn(titleLink, "self-start text-base")}>
          {title}
        </Link>
        <p className="break-words text-fg-muted">
          {[item.organization_name, sector].filter(Boolean).join(" · ") || "—"}
        </p>
        <p className="text-fg">
          {item.voting
            ? t("votes", { voted: item.voting.voted, members: item.voting.members })
            : t("awaiting")}
        </p>
      </div>
      <div className="flex flex-col items-start gap-1.5">
        <p className="font-medium text-fg">
          <Recommendation applicationId={item.id} />
        </p>
        <OverallBadge overall={item.rule_overall} />
        <p>
          <Risk applicationId={item.id} />
        </p>
      </div>
      <Link
        href={href}
        aria-label={t(waiting ? "reviewTitle" : "openTitle", { title })}
        className={buttonVariants({
          variant: primary ? "default" : "outline",
          className: "w-full @min-[48rem]:w-auto",
        })}
      >
        {t(waiting ? "review" : "open")}
      </Link>
    </li>
  );
}

export function DecisionQueue() {
  const t = useTranslations("widgets.decision-queue");
  const locale = useLocale();
  const queue = useBoardQueue();
  const sectors = useSectors();
  const [now] = useState(() => new Date());
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  if (queue.isPending) {
    return (
      <div role="status" aria-busy="true" className="flex flex-col gap-4">
        <span className="sr-only">{t("loading")}</span>
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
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
  const { waiting, voted, decided } = queue.data;
  if (waiting.length === 0 && voted.length === 0 && decided.length === 0) {
    return <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} />;
  }
  const sectorName = (id: string | null) => {
    const sector = sectors.data?.find((item) => item.id === id);
    return sector ? localizedName(sector, locale) : null;
  };
  const heading = (group: "waiting" | "voted" | "decided", count: number) => (
    <h2
      id={`queue-${group}`}
      className="flex items-center gap-2 pb-3 text-lg font-semibold text-fg"
    >
      {t(`groups.${group}`)}
      <span className="min-w-7 rounded-full bg-sunken px-2 py-0.5 text-center text-xs font-medium text-fg-muted tabular-nums">
        {count}
      </span>
    </h2>
  );

  return (
    <div className="flex flex-col gap-10">
      {(
        [
          ["waiting", waiting],
          ["voted", voted],
        ] as const
      ).map(([group, items]) =>
        items.length === 0 ? null : (
          <section key={group} aria-labelledby={`queue-${group}`} data-group={group}>
            {heading(group, items.length)}
            <ul className="flex flex-col border-b border-line">
              {items.map((item, index) => (
                <QueueRow
                  key={item.id}
                  item={item}
                  sector={sectorName(item.sector_id)}
                  now={now}
                  waiting={group === "waiting"}
                  primary={group === "waiting" && index === 0}
                />
              ))}
            </ul>
          </section>
        ),
      )}
      {decided.length === 0 ? null : (
        <section aria-labelledby="queue-decided" data-group="decided">
          {heading("decided", decided.length)}
          <ul className="flex flex-col border-b border-line text-sm">
            {decided.map((item) => (
              <li
                key={item.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 border-t border-line py-3 @min-[48rem]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_7rem_8rem]"
              >
                <Link
                  href={`/board/applications/${item.id}`}
                  className={cn(titleLink, "justify-self-start")}
                >
                  {item.title ?? item.number ?? "—"}
                </Link>
                <span className="hidden truncate text-fg-muted @min-[48rem]:block">
                  {item.organization_name ?? "—"}
                </span>
                <span className="hidden text-right text-fg tabular-nums @min-[48rem]:block">
                  {item.requested_amount === null ? "—" : money.format(item.requested_amount)}
                </span>
                <span className="justify-self-end">
                  <StatusBadge status={item.status} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
