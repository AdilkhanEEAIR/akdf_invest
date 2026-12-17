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
  match: "bg-success-soft text-fg-success",
  mismatch: "bg-danger-soft text-fg-danger",
  missing_in_document: "bg-warning-soft text-fg-warning",
  not_comparable: "bg-sunken text-fg-muted",
};

function isField(value: string): value is (typeof fields)[number] {
  return fields.some((field) => field === value);
}

interface ComparisonTableProps {
  rows: ComparisonRow[];
  explanationsAvailable: boolean;
}

export function ComparisonTable({ rows, explanationsAvailable }: ComparisonTableProps) {
  const t = useTranslations("widgets.comparison-table");
  const locale = useLocale();
  const sectors = useSectors();
  const numbers = numberFormat(locale, { maximumFractionDigits: 2 });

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
    return moneyFields.has(row.field) ? `${numbers.format(value)} USD` : numbers.format(value);
  };

  const explanation = (row: ComparisonRow) => {
    if (row.status !== "mismatch") {
      return "—";
    }
    if (row.explanation) {
      return row.explanation;
    }
    return explanationsAvailable ? "—" : t("explanationUnavailable");
  };

  return (
    <div className="relative overflow-x-auto rounded-xl border-2 border-line-card bg-surface shadow-xs">
      <table className="w-full min-w-[56rem] text-left text-sm">
        <caption className="sr-only">{t("caption")}</caption>
        <thead className="bg-sunken text-xs tracking-wide text-fg-muted uppercase">
          <tr>
            <th scope="col" className="p-3 font-semibold">
              {t("columns.field")}
            </th>
            <th scope="col" className="p-3 font-semibold">
              {t("columns.form")}
            </th>
            <th scope="col" className="p-3 font-semibold">
              {t("columns.document")}
            </th>
            <th scope="col" className="p-3 font-semibold">
              {t("columns.status")}
            </th>
            <th scope="col" className="p-3 font-semibold">
              {t("columns.explanation")}
            </th>
            <th scope="col" className="p-3 font-semibold">
              {t("columns.quote")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.field}
              data-status={row.status}
              className={cn(
                "border-t border-line align-top",
                row.status === "mismatch" && "bg-danger-soft/50",
              )}
            >
              <th scope="row" className="p-3 font-semibold">
                {isField(row.field) ? t(`fields.${row.field}`) : row.field}
              </th>
              <td className="p-3">{format(row, row.form_value, true)}</td>
              <td className="p-3">{format(row, row.document_value, false)}</td>
              <td className="p-3">
                <span
                  className={cn(
                    "inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold",
                    statusStyles[row.status],
                  )}
                >
                  {t(`statuses.${row.status}`)}
                </span>
                {row.deviation_percent !== null ? (
                  <span className="mt-1 block text-xs text-fg-muted tabular-nums">
                    {t("deviation", {
                      value: `${row.deviation_percent > 0 ? "+" : ""}${numbers.format(row.deviation_percent)}`,
                    })}
                  </span>
                ) : null}
              </td>
              <td className="p-3">{explanation(row)}</td>
              <td className="p-3 text-fg-muted">
                {row.quote ? (
                  <>
                    <q className="italic">{row.quote}</q>
                    {row.page ? ` ${t("page", { page: row.page })}` : ""}
                    {row.verified ? null : (
                      <span className="mt-1 block text-xs text-fg-warning">
                        {t("quoteNotFound")}
                      </span>
                    )}
                  </>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
