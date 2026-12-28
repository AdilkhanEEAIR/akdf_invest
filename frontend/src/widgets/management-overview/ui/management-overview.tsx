"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { Overview, OverviewGroup } from "@/entities/overview";
import { Link } from "@/shared/i18n";
import { cn, numberFormat } from "@/shared/lib";
import {
  Button,
  darkSlabClass,
  EmptyState,
  Meter,
  Panel,
  riseStyle,
  StateGlyph,
  surfaceClass,
} from "@/shared/ui";
import { BarTable } from "./bar-table";
import { FunnelColumns } from "./funnel-columns";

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
  const empty = data.submitted === 0 && decisions === 0;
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

  const inWork = data.workload.reduce((sum, item) => sum + item.in_work, 0);
  const key = "flex flex-col gap-3 p-5 @min-[40rem]:p-6";
  const keyLabel = "text-sm font-medium text-fg-muted";
  const keyValue = "font-serif text-[min(2rem,10vw)] leading-10 font-semibold text-fg";

  return (
    <div className="flex flex-col gap-6">
      <div
        role="group"
        aria-label={t("key.title")}
        className="grid gap-4 @min-[36rem]:grid-cols-2 @min-[72rem]:grid-cols-4"
      >
        <section aria-label={t("key.submitted")} className={cn(darkSlabClass, "rise", key)}>
          <h2 className="text-sm font-medium text-fg-on-inverse-muted">{t("key.submitted")}</h2>
          <p className="font-serif text-[min(2rem,10vw)] leading-10 font-semibold">
            {numbers.format(data.submitted)}
          </p>
          <p className="mt-auto text-sm text-fg-on-inverse-muted">
            {t("key.requested", { amount: money.format(data.requested_amount) })}
          </p>
        </section>
        <section
          aria-label={t("decisions.title")}
          className={cn(surfaceClass, "rise", key)}
          style={riseStyle(1)}
        >
          <h2 className={keyLabel}>{t("decisions.title")}</h2>
          {decisions === 0 ? (
            <p className="text-fg">{t("decisions.none")}</p>
          ) : (
            <>
              <p className="font-serif text-2xl leading-10 font-semibold text-fg">{share}</p>
              <Meter value={approved / decisions} tone="good" />
              <dl className="mt-auto flex flex-wrap gap-x-5 gap-y-1 text-sm">
                {(
                  [
                    ["approved", approved],
                    ["rejected", rejected],
                  ] as const
                ).map(([status, value]) => (
                  <div key={status} className="flex items-baseline gap-1.5">
                    <dt className="text-fg-muted">{t(`decisions.${status}`)}</dt>
                    <dd>{count(value, { ...decided, status }, t(`decisions.${status}`))}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </section>
        <section
          aria-label={t("overdue.title")}
          className={cn(surfaceClass, "rise", key, overdue > 0 && "border-line-danger")}
          style={riseStyle(2)}
        >
          <StateGlyph
            tone={overdue > 0 ? "bad" : "good"}
            state={overdue > 0 ? "attention" : "done"}
            className="size-7"
          />
          <h2
            className={cn(
              "font-serif text-xl leading-7 font-semibold",
              overdue > 0 ? "text-fg-danger" : "text-fg",
            )}
          >
            {overdue > 0 ? t("overdue.some", { count: overdue }) : t("overdue.none")}
          </h2>
          {overdue > 0 ? (
            <ul className="mt-auto flex flex-col gap-1 text-sm text-fg">
              {data.overdue.map((item) => (
                <li key={item.code} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 break-words">{item.title}</span>
                  {count(item.count, { stage: item.code, stage_overdue: "1" }, item.title)}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
        <section
          aria-label={t("key.inWork")}
          className={cn(surfaceClass, "rise", key)}
          style={riseStyle(3)}
        >
          <h2 className={keyLabel}>{t("key.inWork")}</h2>
          <p className={keyValue}>{numbers.format(inWork)}</p>
          <p className="mt-auto text-sm text-fg-muted">{t("key.inWorkNote")}</p>
        </section>
      </div>

      {empty ? (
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
        <FunnelColumns
          title={t("funnel.title")}
          note={t("funnel.note")}
          steps={[
            {
              key: "submitted",
              title: t("funnel.submitted"),
              value: data.submitted,
              count: count(data.submitted, submitted, t("funnel.submitted")),
            },
            ...data.funnel.map((item) => ({
              key: item.code,
              title: item.title,
              value: item.count,
              count: count(item.count, { ...submitted, stage: item.code }, item.title),
            })),
            {
              key: "approved",
              title: t("funnel.approved"),
              value: data.approved_of_submitted,
              count: count(
                data.approved_of_submitted,
                { ...submitted, status: "approved" },
                t("funnel.approved"),
              ),
            },
          ]}
        />
      )}

      <div data-row="2" className="card-grid grid gap-5">
        {empty ? null : (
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
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {item.title}
                    {late ? (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-fg-danger">
                        <StateGlyph tone="bad" state="attention" />
                        {t("durations.late")}
                      </span>
                    ) : null}
                  </span>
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
        {!empty && data.regions.length > 0 ? groups("regions", data.regions, "region_id") : null}
        {!empty && data.sectors.length > 0 ? groups("sectors", data.sectors, "sector_id") : null}
      </div>

      {empty ? null : data.rejection_reasons.length > 0 ? (
        <BarTable
          title={t("reasons.title")}
          labelHeader={t("columns.reason")}
          headers={[t("columns.votes")]}
          rows={data.rejection_reasons.map((item) => ({
            key: item.code,
            label: item.title,
            value: item.votes,
            cells: [count(item.votes, { ...decided, rejection_reason: item.code }, item.title)],
          }))}
        />
      ) : (
        <Panel id="overview-reasons" title={t("reasons.title")}>
          <p className="text-fg-muted">{t("reasons.none")}</p>
        </Panel>
      )}
    </div>
  );
}
