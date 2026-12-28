"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ComparisonRow } from "@/entities/ai-analysis";
import { localizedName, useSectors } from "@/entities/reference";
import { cn, numberFormat } from "@/shared/lib";

const moneyFields = new Set(["requested_amount", "total_project_cost", "projected_annual_revenue"]);
const fields = [
  "requested_amount",
  "total_project_cost",
  "sector",
  "new_jobs_count",
  "implementation_months",
  "investment_term_months",
  "projected_annual_revenue",
  "payback_months",
] as const;

const statusStyles: Record<ComparisonRow["status"], string> = {
  match: "text-fg-success",
  mismatch: "font-semibold text-fg-danger",
  missing_in_document: "text-fg-warning",
  not_comparable: "text-fg-muted",
};

function isField(value: string): value is (typeof fields)[number] {
  return fields.some((field) => field === value);
}

interface ComparisonTableProps {
  rows: ComparisonRow[];
  explanationsAvailable: boolean;
}

const headers = ["field", "form", "document", "status", "explanation"] as const;
const cell =
  "block @min-[64rem]:table-cell @min-[64rem]:border-t @min-[64rem]:border-line @min-[64rem]:px-4 @min-[64rem]:py-4 @min-[64rem]:group-first:border-t-0";

export function ComparisonTable({ rows, explanationsAvailable }: ComparisonTableProps) {
  const t = useTranslations("widgets.comparison-table");
  const locale = useLocale();
  const sectors = useSectors();
  const numbers = numberFormat(locale, { maximumFractionDigits: 2 });
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  const format = (row: ComparisonRow, value: ComparisonRow["form_value"], fromForm: boolean) => {
    if (value === null) {
      return "—";
    }
    if (typeof value === "string") {
      if (fromForm && row.field === "sector") {
        const sector = (sectors.data ?? []).find((item) => item.code === value);
        return sector ? localizedName(sector, locale) : value;
      }
      return value;
    }
    return moneyFields.has(row.field) ? money.format(value) : numbers.format(value);
  };

  const explanation = (row: ComparisonRow) => {
    if (row.status !== "mismatch") {
      return null;
    }
    if (row.explanation) {
      return row.explanation;
    }
    return explanationsAvailable ? null : t("explanationUnavailable");
  };

  return (
    <table className="block w-full border-separate border-spacing-0 text-left text-sm @min-[64rem]:table @min-[64rem]:rounded-2xl @min-[64rem]:border @min-[64rem]:border-line @min-[64rem]:bg-surface @min-[64rem]:shadow-sm">
      <caption className="sr-only">{t("caption")}</caption>
      <thead className="hidden @min-[64rem]:table-header-group">
        <tr>
          {headers.map((header) => (
            <th
              key={header}
              scope="col"
              className="border-b border-line px-4 py-3.5 text-xs font-semibold tracking-wide whitespace-nowrap text-fg-muted uppercase"
            >
              {t(`columns.${header}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="flex flex-col gap-3 @min-[64rem]:table-row-group">
        {rows.map((row) => {
          const text = explanation(row);
          return (
            <tr
              key={row.field}
              data-status={row.status}
              className="group grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl border border-line bg-surface p-4 align-top shadow-sm @min-[64rem]:table-row @min-[64rem]:border-0 @min-[64rem]:bg-transparent @min-[64rem]:p-0 @min-[64rem]:shadow-none"
            >
              <th scope="row" className={cn(cell, "col-start-1 row-start-1 font-semibold text-fg")}>
                {isField(row.field) ? t(`fields.${row.field}`) : row.field}
              </th>
              <td className={cn(cell, "row-start-2 text-fg tabular-nums")}>
                <span className="block text-xs text-fg-muted @min-[64rem]:hidden">
                  {t("columns.form")}
                </span>
                {format(row, row.form_value, true)}
              </td>
              <td className={cn(cell, "row-start-2 text-fg tabular-nums")}>
                <span className="block text-xs text-fg-muted @min-[64rem]:hidden">
                  {t("columns.document")}
                </span>
                {format(row, row.document_value, false)}
              </td>
              <td
                className={cn(
                  cell,
                  "col-start-2 row-start-1 text-right whitespace-nowrap @min-[64rem]:text-left",
                  statusStyles[row.status],
                )}
              >
                {t(`statuses.${row.status}`)}
                {row.deviation_percent !== null ? (
                  <span className="block text-xs tabular-nums">
                    {t("deviation", {
                      value: `${row.deviation_percent > 0 ? "+" : ""}${numbers.format(row.deviation_percent)}`,
                    })}
                  </span>
                ) : null}
              </td>
              <td className={cn(cell, "col-span-2 row-start-3 text-fg empty:hidden")}>
                {text ? <p>{text}</p> : null}
                {row.quote ? (
                  <p className={cn("text-fg-muted", text && "mt-1.5")}>
                    <q className="italic">{row.quote}</q>
                    {row.page ? ` ${t("page", { page: row.page })}` : ""}
                    {row.verified ? null : (
                      <span className="mt-1 block text-xs text-fg-warning">
                        {t("quoteNotFound")}
                      </span>
                    )}
                  </p>
                ) : null}
                {!text && !row.quote ? <span className="hidden @min-[64rem]:inline">—</span> : null}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
