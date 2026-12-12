export function formatters(locale: string) {
  const money = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  return {
    money: (value: number | null) => (value === null ? "—" : money.format(value)),
    number: (value: number | null) => (value === null ? "—" : number.format(value)),
    date: (value: string | null) => (value ? date.format(new Date(value)) : "—"),
    day: (value: string | null) => (value ? date.format(new Date(`${value}T00:00:00Z`)) : "—"),
  };
}

export function snapshotText(snapshot: Record<string, unknown> | null | undefined, key: string) {
  const value = snapshot?.[key];
  return typeof value === "string" || typeof value === "number" ? String(value) : "—";
}
