"use client";

import { useLocale, useTranslations } from "next-intl";
import type { CalendarEvent } from "@/entities/calendar-event";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
import { surfaceClass } from "@/shared/ui";
import { dayDate, isWeekend, monthWeeks } from "../lib/month";
import { dots, eventHref, eventKey, type CalendarRole } from "./event-link";

const SHOWN = 3;
const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

interface MonthGridProps {
  month: string;
  title: string;
  today: string;
  events: CalendarEvent[];
  role: CalendarRole;
  dayHref: (day: string) => string;
}

export function MonthGrid({ month, title, today, events, role, dayHref }: MonthGridProps) {
  const t = useTranslations("pages.event-calendar");
  const locale = useLocale();
  const long = dateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });
  const weeks = monthWeeks(month);

  return (
    <div className={cn(surfaceClass, "overflow-hidden")}>
      <table key={month} className="tab-enter w-full table-fixed border-collapse text-sm">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr>
            {weekdays.map((weekday, index) => (
              <th
                key={weekday}
                scope="col"
                abbr={long.format(dayDate(weeks[0]?.[index] ?? today))}
                className="bg-sunken px-2 py-2.5 text-left text-xs font-semibold text-fg-muted"
              >
                {t(`weekdays.${weekday}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((day) => {
                const inside = day.startsWith(month);
                const own = events.filter((event) => event.day === day);
                const shown = own.length > SHOWN + 1 ? own.slice(0, SHOWN) : own;
                return (
                  <td
                    key={day}
                    data-day={day}
                    aria-current={day === today ? "date" : undefined}
                    className={cn(
                      "h-28 border-t border-l border-line p-2 align-top transition-colors duration-(--duration-fast) first:border-l-0 hover:bg-brand-subtle",
                      isWeekend(day) ? "bg-page" : "bg-surface",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-grid min-w-6 place-items-center rounded-full text-xs leading-6 tabular-nums",
                        day === today
                          ? "bg-brand font-semibold text-fg-on-brand"
                          : inside
                            ? "font-semibold text-fg"
                            : "text-fg-muted",
                      )}
                    >
                      {Number(day.slice(8))}
                      {day === today ? <span className="sr-only">, {t("today")}</span> : null}
                    </span>
                    {shown.length > 0 ? (
                      <ul className="mt-1 flex flex-col gap-1">
                        {shown.map((event) => (
                          <li key={eventKey(event)}>
                            <Link
                              href={eventHref(event, role)}
                              className={cn(
                                "flex gap-1.5 rounded-lg px-1.5 py-1 text-xs leading-4 transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-line-brand",
                                event.is_overdue
                                  ? "bg-danger-soft text-fg-danger"
                                  : "bg-sunken text-fg hover:bg-brand-soft",
                              )}
                            >
                              <span
                                aria-hidden="true"
                                className={cn(
                                  "mt-1 size-2 shrink-0 rounded-full",
                                  event.is_overdue ? "bg-danger-strong" : dots[event.kind],
                                )}
                              />
                              <span className="min-w-0 break-words">
                                {t(`short.${event.kind}`)}{" "}
                                <span
                                  className={cn(
                                    "whitespace-nowrap",
                                    !event.is_overdue && "text-fg-muted",
                                  )}
                                >
                                  {event.number}
                                </span>
                                {event.is_overdue ? (
                                  <span className="block">{t("overdue")}</span>
                                ) : null}
                                <span className="sr-only">: {event.title}</span>
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {own.length > shown.length ? (
                      <Link
                        href={dayHref(day)}
                        className="mt-1 inline-block rounded-sm text-xs font-medium text-fg-brand underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-line-brand"
                      >
                        {t("more", { count: own.length - shown.length })}
                      </Link>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
