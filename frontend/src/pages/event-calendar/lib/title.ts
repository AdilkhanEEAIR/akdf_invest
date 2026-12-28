import { dateTimeFormat } from "@/shared/lib";
import { dayDate } from "./month";

export function monthTitle(month: string, locale: string): string {
  const name = dateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(
    dayDate(`${month}-01`),
  );
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`;
}
