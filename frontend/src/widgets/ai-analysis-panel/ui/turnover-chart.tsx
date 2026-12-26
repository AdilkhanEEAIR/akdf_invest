"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { BankStatementResult } from "@/entities/ai-analysis";
import { cn, dateTimeFormat, numberFormat } from "@/shared/lib";

const ALL_LABELS = 12;

function height(value: number, top: number): string {
  return `${String((value / top) * 100)}%`;
}

export function monthDate(month: string): Date {
  return new Date(`${month}-01T00:00:00Z`);
}

export function TurnoverChart({ months }: { months: BankStatementResult["months"] }) {
  const t = useTranslations("widgets.ai-analysis-panel.statement");
  const locale = useLocale();
  const money = numberFormat(locale, { maximumFractionDigits: 0 });
  const short = dateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  const long = dateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const [active, setActive] = useState<string | null>(null);
  const top = Math.max(...months.flatMap((item) => [item.credit, item.debit]), 1);
  const step = Math.ceil(months.length / ALL_LABELS);
  const shown = months.find((item) => item.month === active);

  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-2">
          <span className="size-2.5 rounded-sm bg-brand" />
          {t("credit")}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="size-2.5 rounded-sm bg-data-info" />
          {t("debit")}
        </span>
        <span className="min-h-4 text-fg tabular-nums">
          {shown
            ? t("month", {
                month: long.format(monthDate(shown.month)),
                credit: money.format(shown.credit),
                debit: money.format(shown.debit),
              })
            : null}
        </span>
      </div>
      <div
        className="flex h-40 border-b border-line"
        onPointerLeave={() => {
          setActive(null);
        }}
      >
        {months.map((item) => (
          <div
            key={item.month}
            data-month={item.month}
            className={cn(
              "flex min-w-0 flex-1 items-end justify-center gap-0.5 px-px pt-2",
              active === item.month && "bg-sunken",
            )}
            onPointerEnter={() => {
              setActive(item.month);
            }}
          >
            <span
              className="w-full max-w-3 rounded-t-sm bg-brand"
              style={{ height: height(item.credit, top) }}
            />
            <span
              className="w-full max-w-3 rounded-t-sm bg-data-info"
              style={{ height: height(item.debit, top) }}
            />
          </div>
        ))}
      </div>
      <div className="flex text-center text-xs text-fg-muted">
        {months.map((item, index) => (
          <span
            key={item.month}
            className={cn(
              "min-w-0 flex-1 whitespace-nowrap",
              index % step !== 0 && "invisible",
              index % 2 !== 0 && "@max-[36rem]:invisible",
            )}
          >
            {short.format(monthDate(item.month))}
          </span>
        ))}
      </div>
    </div>
  );
}
