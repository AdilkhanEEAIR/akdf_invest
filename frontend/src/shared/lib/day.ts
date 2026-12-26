import { dateTimeFormat } from "./intl";

function two(value: number): string {
  return String(value).padStart(2, "0");
}

export function isoDay(value: Date): string {
  return [value.getFullYear(), two(value.getMonth() + 1), two(value.getDate())].join("-");
}

export function addDays(day: string, count: number): string {
  const value = new Date(`${day}T12:00:00`);
  value.setDate(value.getDate() + count);
  return isoDay(value);
}

export function afterWorkdays(day: string, count: number): string {
  let current = day;
  for (let left = count; left > 0;) {
    current = addDays(current, 1);
    const weekday = new Date(`${current}T12:00:00`).getDay();
    if (weekday !== 0 && weekday !== 6) {
      left -= 1;
    }
  }
  return current;
}

export function dayFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
): (day: string) => string {
  const format = dateTimeFormat(locale, { ...options, timeZone: "UTC" });
  return (day) => format.format(new Date(`${day}T00:00:00Z`));
}
