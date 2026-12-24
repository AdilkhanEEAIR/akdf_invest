"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Overview, OverviewGroup } from "@/entities/overview";
import { Link } from "@/shared/i18n";
import { cn, numberFormat } from "@/shared/lib";
import { Button, EmptyState } from "@/shared/ui";
import { BarTable } from "./bar-table";

const SMALL_SAMPLE = 5;

interface ManagementOverviewProps {
  data: Overview;
  listHref: string;
  onShowYear?: (() => void) | undefined;
}

type ListQuery = Record<string, string>;

export function ManagementOverview({ data, listHref, onShowYear }: ManagementOverviewProps) {
  const t = useTranslations("widgets.management-overview");
  const locale = useLocale();
  const numbers = numberFormat(locale, { maximumFractionDigits: 1 });
  const shares = numberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const submitted: ListQuery = { submitted_from: data.date_from, submitted_to: data.date_to };
  const decided: ListQuery = { decided_from: data.date_from, decided_to: data.date_to };
  const count = (value: number, query: ListQuery, subject: string): ReactNode =>
    value === 0 ? (
      "0"
    ) : (
      <Link
        href={`${listHref}?${new URLSearchParams(query).toString()}`}
        className="inline-block min-w-6 font-semibold text-fg-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
      >
        {numbers.format(value)}
        <span className="sr-only">, {t("open", { subject })}</span>
      </Link>
    );

  const overdue = data.overdue.reduce((sum, item) => sum + item.count, 0);
  const { approved, rejected } = data.decisions;
  const decisions = approved + rejected;
  const share =
    decisions < SMALL_SAMPLE
      ? t("decisions.small", { approved, total: decisions })
      : t("decisions.share", { share: shares.format(approved / decisions) });

  const groups = (kind: "regions" | "sectors", items: OverviewGroup[], filter: string) => (
    <BarTable
      title={t(`${kind}.title`)}
      labelHeader={t(`${kind}.name`)}
      headers={[t("columns.applications"), t("columns.amount")]}
      rows={items.map((item) => {
        const title = item.title ?? t("unknown");
        return {
          key: item.id ?? "none",
          label: title,
          value: item.count,
          cells: [
            item.id ? count(item.count, { ...submitted, [filter]: item.id }, title) : item.count,
            money.format(item.requested_amount),
          ],
        };
      })}
    />
  );

  return (
    <div className="flex flex-col gap-8">
      <section
        aria-label={t("overdue.title")}
        className="flex flex-wrap items-center gap-x-8 gap-y-2"
      >
        <h2
          className={cn(
            "flex items-center gap-2 font-semibold",
            overdue > 0 ? "text-fg-danger" : "text-fg-success",
          )}
        >
          {overdue > 0 ? (
            <TriangleAlert aria-hidden="true" className="size-5" />
          ) : (
            <CircleCheck aria-hidden="true" className="size-5" />
          )}
          {overdue > 0 ? t("overdue.some", { count: overdue }) : t("overdue.none")}
        </h2>
        {overdue > 0 ? (
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-fg">
            {data.overdue.map((item) => (
              <li key={item.code}>
                {item.title}:{" "}
                {count(item.count, { stage: item.code, stage_overdue: "1" }, item.title)}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {data.submitted === 0 && decisions === 0 ? (
        <EmptyState
          title={t("empty")}
          illustration={null}
          action={
            onShowYear ? (
              <Button type="button" variant="outline" onClick={onShowYear}>
                {t("showYear")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="grid gap-x-10 gap-y-8 @min-[64rem]:grid-cols-2">
            <BarTable
              title={t("funnel.title")}
              note={t("funnel.note", { amount: money.format(data.requested_amount) })}
              labelHeader={t("columns.stage")}
              headers={[t("columns.applications")]}
              rows={[
                {
                  key: "submitted",
                  label: t("funnel.submitted"),
                  value: data.submitted,
                  cells: [count(data.submitted, submitted, t("funnel.submitted"))],
                },
                ...data.funnel.map((item) => ({
                  key: item.code,
                  label: item.title,
                  value: item.count,
                  cells: [count(item.count, { ...submitted, stage: item.code }, item.title)],
                })),
                {
                  key: "approved",
                  label: t("funnel.approved"),
                  value: data.approved_of_submitted,
                  cells: [
                    count(
                      data.approved_of_submitted,
                      { ...submitted, status: "approved" },
                      t("funnel.approved"),
                    ),
                  ],
                },
              ]}
            />
            <BarTable
              title={t("durations.title")}
              note={t("durations.note")}
              labelHeader={t("columns.stage")}
              headers={[t("columns.average"), t("columns.norm"), t("columns.finished")]}
              rows={data.durations.map((item) => {
                const late =
                  item.average_days !== null &&
                  item.norm_days !== null &&
                  item.average_days > item.norm_days;
                return {
                  key: item.code,
                  label: (
                    <>
                      {item.title}
                      {late ? (
                        <span className="ml-2 inline-flex items-center gap-1 text-xs font-semibold text-fg-danger">
                          <TriangleAlert aria-hidden="true" className="size-3.5" />
                          {t("durations.late")}
                        </span>
                      ) : null}
                    </>
                  ),
                  value: item.average_days ?? 0,
                  mark: item.norm_days,
                  warning: late,
                  cells: [
                    item.average_days === null ? "—" : numbers.format(item.average_days),
                    item.norm_days ?? "—",
                    item.finished,
                  ],
                };
              })}
            />
            <section
              aria-label={t("decisions.title")}
              className="flex flex-col gap-4 border-t border-line pt-5"
            >
              <h2 className="text-lg font-semibold text-fg">{t("decisions.title")}</h2>
              {decisions === 0 ? (
                <p className="text-sm text-fg-muted">{t("decisions.none")}</p>
              ) : (
                <>
                  <p className="text-2xl font-semibold text-fg tabular-nums">{share}</p>
                  <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
                    {(
                      [
                        ["approved", approved],
                        ["rejected", rejected],
                      ] as const
                    ).map(([status, value]) => (
                      <div key={status}>
                        <dt className="text-fg-muted">{t(`decisions.${status}`)}</dt>
                        <dd>{count(value, { ...decided, status }, t(`decisions.${status}`))}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
            </section>
            {data.rejection_reasons.length > 0 ? (
              <BarTable
                title={t("reasons.title")}
                labelHeader={t("columns.reason")}
                headers={[t("columns.votes")]}
                rows={data.rejection_reasons.map((item) => ({
                  key: item.code,
                  label: item.title,
                  value: item.votes,
                  cells: [
                    count(item.votes, { ...decided, rejection_reason: item.code }, item.title),
                  ],
                }))}
              />
            ) : (
              <section
                aria-label={t("reasons.title")}
                className="flex flex-col gap-3 border-t border-line pt-5"
              >
                <h2 className="text-lg font-semibold text-fg">{t("reasons.title")}</h2>
                <p className="text-sm text-fg-muted">{t("reasons.none")}</p>
              </section>
            )}
            {data.regions.length > 0 ? groups("regions", data.regions, "region_id") : null}
            {data.sectors.length > 0 ? groups("sectors", data.sectors, "sector_id") : null}
          </div>
        </>
      )}

      {data.workload.length > 0 ? (
        <BarTable
          title={t("workload.title")}
          note={t("workload.note")}
          labelHeader={t("columns.analyst")}
          headers={[t("columns.inWork"), t("columns.overdue")]}
          rows={data.workload.map((item) => {
            const name = item.name ?? t("workload.unassigned");
            const who: ListQuery = item.analyst_id
              ? { in_work: "1", assigned_analyst_id: item.analyst_id }
              : { in_work: "1", unassigned: "1" };
            return {
              key: item.analyst_id ?? "none",
              label: name,
              value: item.in_work,
              cells: [
                count(item.in_work, who, name),
                count(item.overdue, { ...who, stage_overdue: "1" }, name),
              ],
            };
          })}
        />
      ) : null}
    </div>
  );
}
