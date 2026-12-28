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
import { VoteSeats } from "@/entities/voting";
import { Link } from "@/shared/i18n";
import { cn, numberFormat } from "@/shared/lib";
import {
  buttonVariants,
  CountMark,
  coverLinkClass,
  DataTable,
  EmptyState,
  ErrorState,
  liftClass,
  Mark,
  riseStyle,
  Skeleton,
  surfaceClass,
  wellClass,
} from "@/shared/ui";

const adviceTones = {
  approve: "good",
  approve_with_conditions: "warning",
  reject: "bad",
} as const;

const ruleTones = {
  eligible: "good",
  eligible_with_warnings: "warning",
  not_eligible: "bad",
} as const;

const riskTones = { low: "good", medium: "warning", high: "bad" } as const;

function Recommendation({ applicationId }: { applicationId: string }) {
  const t = useTranslations("widgets.decision-queue.analyst");
  const conclusion = useConclusion(applicationId);
  const advice = conclusion.data?.recommendation;
  return <Mark tone={advice ? adviceTones[advice] : "none"}>{t(advice ?? "none")}</Mark>;
}

function Risk({ applicationId }: { applicationId: string }) {
  const t = useTranslations("widgets.decision-queue.risk");
  const locale = useLocale();
  const risk = useRiskScore(applicationId);
  const percent = numberFormat(locale, { maximumFractionDigits: 0 });

  if (!risk.data) {
    return <Mark>{t("none")}</Mark>;
  }
  return (
    <Mark tone={riskTones[risk.data.band]}>
      {t(risk.data.band, { percent: percent.format(risk.data.score * 100) })}
    </Mark>
  );
}

interface QueueCardProps {
  item: ApplicationListItem;
  sector: string | null;
  now: Date;
  primary: boolean;
  waiting: boolean;
}

function QueueCard({ item, sector, now, primary, waiting }: QueueCardProps) {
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
    <article className={cn(surfaceClass, liftClass, "relative flex w-full flex-col")}>
      <div className="flex flex-1 flex-col gap-5 p-5 @min-[40rem]:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="font-serif text-[1.75rem] leading-9 font-semibold text-fg">
            <span className="sr-only">{t("amount")}: </span>
            {item.requested_amount === null ? "—" : money.format(item.requested_amount)}
          </p>
          <StageDue stage={item.current_stage} decisionDueAt={item.decision_due_at} now={now} />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <Link
            href={href}
            className={cn(coverLinkClass, "self-start text-lg font-semibold break-words text-fg")}
          >
            {title}
          </Link>
          <p className="text-sm break-words text-fg-muted">
            {[item.organization_name, sector].filter(Boolean).join(" · ") || "—"}
          </p>
        </div>
        <div className={cn(wellClass, "mt-auto flex flex-col gap-2.5")}>
          <Recommendation applicationId={item.id} />
          <Mark tone={item.rule_overall ? ruleTones[item.rule_overall] : "none"}>
            {t(`rules.${item.rule_overall ?? "none"}`)}
          </Mark>
          <Risk applicationId={item.id} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-b-xl border-t border-line bg-page px-5 py-4 @min-[40rem]:px-6">
        <div className="flex flex-col gap-2 text-sm font-medium text-fg">
          {item.voting ? (
            <VoteSeats voted={item.voting.voted} members={item.voting.members} />
          ) : null}
          <p>
            {item.voting
              ? t("votes", { voted: item.voting.voted, members: item.voting.members })
              : t("awaiting")}
          </p>
        </div>
        <Link
          href={href}
          aria-label={t(waiting ? "reviewTitle" : "openTitle", { title })}
          className={buttonVariants({
            variant: primary ? "default" : "outline",
            className: "relative w-full @min-[30rem]:w-auto",
          })}
        >
          {t(waiting ? "review" : "open")}
        </Link>
      </div>
    </article>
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
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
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
      className="flex items-baseline gap-2.5 font-serif text-xl font-semibold text-fg"
    >
      {t(`groups.${group}`)}
      <CountMark value={count} />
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
          <section
            key={group}
            aria-labelledby={`queue-${group}`}
            data-group={group}
            className="flex flex-col gap-4"
          >
            {heading(group, items.length)}
            <ul data-row="2" className="card-grid grid gap-5">
              {items.map((item, index) => (
                <li key={item.id} className="rise flex" style={riseStyle(index)}>
                  <QueueCard
                    item={item}
                    sector={sectorName(item.sector_id)}
                    now={now}
                    waiting={group === "waiting"}
                    primary={group === "waiting" && index === 0}
                  />
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
      {decided.length === 0 ? null : (
        <section
          aria-labelledby="queue-decided"
          data-group="decided"
          className="flex flex-col gap-4"
        >
          {heading("decided", decided.length)}
          <DataTable
            caption={t("groups.decided")}
            columns={[
              { key: "project", label: t("columns.project") },
              { key: "company", label: t("columns.company") },
              { key: "amount", label: t("amount"), end: true },
              { key: "decision", label: t("columns.decision") },
            ]}
            rows={decided.map((item) => {
              const href = `/board/applications/${item.id}`;
              return {
                key: item.id,
                href,
                cells: [
                  <Link
                    key="project"
                    href={href}
                    className="rounded text-base font-semibold break-words text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                  >
                    {item.title ?? item.number ?? "—"}
                  </Link>,
                  item.organization_name ?? "—",
                  <span key="amount" className="font-serif text-base font-semibold">
                    {item.requested_amount === null ? "—" : money.format(item.requested_amount)}
                  </span>,
                  <StatusBadge key="decision" status={item.status} />,
                ],
              };
            })}
          />
        </section>
      )}
    </div>
  );
}
