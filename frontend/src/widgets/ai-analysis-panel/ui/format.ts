import type { IndicatorValue } from "@/entities/ai-analysis";
import { dateTimeFormat, numberFormat } from "@/shared/lib";

const moneyFields = new Set(["requested_amount", "total_project_cost", "projected_annual_revenue"]);

export function formatValue(
  field: string,
  value: IndicatorValue,
  locale: string,
  unit?: string | null,
): string | null {
  if (value === null) {
    return null;
  }
  if (typeof value === "string") {
    return value;
  }
  const number = numberFormat(locale, { maximumFractionDigits: 2 }).format(value);
  if (moneyFields.has(field)) {
    return `${number} ${unit && /^[A-Z]{3}$/.test(unit) ? unit : "USD"}`;
  }
  return number;
}

export function formatDateTime(value: string, locale: string): string {
  return dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(value),
  );
}
