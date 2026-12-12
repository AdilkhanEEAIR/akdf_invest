"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ComparisonRow } from "@/entities/ai-analysis";
import { localizedName, useSectors } from "@/entities/reference";
import { cn } from "@/shared/lib";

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
  match: "bg-emerald-100 text-emerald-900",
  mismatch: "bg-red-100 text-red-900",
  missing_in_document: "bg-amber-100 text-amber-900",
  not_comparable: "bg-muted text-muted-foreground",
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
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });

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
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[56rem] text-left text-sm">
        <caption className="sr-only">{t("caption")}</caption>
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th scope="col" className="p-3 font-medium">
              {t("columns.field")}
            </th>
            <th scope="col" className="p-3 font-medium">
              {t("columns.form")}
            </th>
            <th scope="col" className="p-3 font-medium">
              {t("columns.document")}
            </th>
            <th scope="col" className="p-3 font-medium">
              {t("columns.status")}
            </th>
            <th scope="col" className="p-3 font-medium">
              {t("columns.explanation")}
            </th>
            <th scope="col" className="p-3 font-medium">
              {t("columns.quote")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.field}
              data-status={row.status}
              className={cn("border-t align-top", row.status === "mismatch" && "bg-red-50")}
            >
              <th scope="row" className="p-3 font-medium">
                {isField(row.field) ? t(`fields.${row.field}`) : row.field}
              </th>
              <td className="p-3">{format(row, row.form_value, true)}</td>
              <td className="p-3">{format(row, row.document_value, false)}</td>
              <td className="p-3">
                <span
                  className={cn(
                    "inline-block rounded-full px-2 py-0.5 text-xs font-medium",
                    statusStyles[row.status],
                  )}
                >
                  {t(`statuses.${row.status}`)}
                </span>
                {row.deviation_percent !== null ? (
                  <span className="text-muted-foreground mt-1 block text-xs">
                    {t("deviation", {
                      value: `${row.deviation_percent > 0 ? "+" : ""}${numbers.format(row.deviation_percent)}`,
                    })}
                  </span>
                ) : null}
              </td>
              <td className="p-3">{explanation(row)}</td>
              <td className="text-muted-foreground p-3">
                {row.quote ? (
                  <>
                    <q className="italic">{row.quote}</q>
                    {row.page ? ` ${t("page", { page: row.page })}` : ""}
                    {row.verified ? null : (
                      <span className="mt-1 block text-xs text-amber-800">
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
