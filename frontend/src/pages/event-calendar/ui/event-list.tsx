"use client";

import { useLocale, useTranslations } from "next-intl";
import type { CalendarEvent } from "@/entities/calendar-event";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
import { coverLinkClass, DayLeaf, liftClass, riseStyle, surfaceClass } from "@/shared/ui";
import { dayDate } from "../lib/month";
import { dots, eventHref, eventKey, type CalendarRole } from "./event-link";

interface EventListProps {
  events: CalendarEvent[];
  today: string;
  role: CalendarRole;
}

export function EventList({ events, today, role }: EventListProps) {
  const t = useTranslations("pages.event-calendar");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const weekday = dateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });
  const days = [...new Set(events.map((event) => event.day))];

  return (
    <div className="flex flex-col gap-6">
      {days.map((day, index) => (
        <section
          key={day}
          id={`day-${day}`}
          aria-labelledby={`title-${day}`}
          className="rise flex scroll-mt-24 items-start gap-4"
          style={riseStyle(index)}
        >
          <DayLeaf date={dayDate(day)} timeZone="UTC" tone={day < today ? "calm" : "brand"} />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <h2 id={`title-${day}`} className="pt-1 font-semibold text-fg">
              {date.format(dayDate(day))}
              <span className="font-normal text-fg-muted">
                , {day === today ? t("today") : weekday.format(dayDate(day))}
              </span>
            </h2>
            <ul className="grid gap-3 @min-[64rem]:grid-cols-2">
              {events
                .filter((event) => event.day === day)
                .map((event) => (
                  <li
                    key={eventKey(event)}
                    className={cn(
                      surfaceClass,
                      liftClass,
                      "group relative flex min-w-0 flex-col gap-1.5 p-4 text-sm",
                    )}
                  >
                    <span className="flex items-center gap-2 text-fg-muted">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-2.5 shrink-0 rounded-full",
                          event.is_overdue ? "bg-danger-strong" : dots[event.kind],
                        )}
                      />
                      <span>
                        {t(`kinds.${event.kind}`)}
                        {event.is_overdue ? (
                          <span className="font-semibold text-fg-danger">, {t("overdue")}</span>
                        ) : null}
                      </span>
                    </span>
                    <Link
                      href={eventHref(event, role)}
                      className={cn(
                        coverLinkClass,
                        "w-fit max-w-full text-base font-semibold break-words text-fg transition-colors duration-(--duration-fast) group-hover:text-fg-brand",
                      )}
                    >
                      {event.title ?? event.number ?? t("untitled")}
                    </Link>
                    <p className="text-fg-muted">
                      {[event.number, event.text].filter(Boolean).join(" · ")}
                    </p>
                  </li>
                ))}
            </ul>
          </div>
        </section>
      ))}
    </div>
  );
}
