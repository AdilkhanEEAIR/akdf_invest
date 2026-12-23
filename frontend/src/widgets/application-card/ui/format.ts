import { dateTimeFormat, numberFormat } from "@/shared/lib";

export function formatters(locale: string) {
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const number = numberFormat(locale, { maximumFractionDigits: 2 });
  const date = dateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const short = dateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  return {
    money: (value: number | null) => (value === null ? "—" : money.format(value)),
    number: (value: number | null) => (value === null ? "—" : number.format(value)),
    date: (value: string | null) => (value ? date.format(new Date(value)) : "—"),
    short: (value: string) => short.format(new Date(value)),
    day: (value: string | null) => (value ? date.format(new Date(`${value}T00:00:00Z`)) : "—"),
  };
}

export function snapshotText(snapshot: Record<string, unknown> | null | undefined, key: string) {
  const value = snapshot?.[key];
  return typeof value === "string" || typeof value === "number" ? String(value) : "—";
}
