"use client";

import { useLocale, useTranslations } from "next-intl";
import type { CalendarEvent } from "@/entities/calendar-event";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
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
      {days.map((day) => (
        <section
          key={day}
          id={`day-${day}`}
          aria-labelledby={`title-${day}`}
          className="scroll-mt-24"
        >
          <h2 id={`title-${day}`} className="pb-2 font-semibold text-fg">
            {date.format(dayDate(day))}
            <span className="font-normal text-fg-muted">
              , {day === today ? t("today") : weekday.format(dayDate(day))}
            </span>
          </h2>
          <ul className="flex flex-col border-b border-line">
            {events
              .filter((event) => event.day === day)
              .map((event) => (
                <li
                  key={eventKey(event)}
                  className="grid gap-x-6 gap-y-1 border-t border-line py-3 text-sm @min-[48rem]:grid-cols-[13rem_minmax(0,1fr)]"
                >
                  <span className="flex items-start gap-2 text-fg">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-1.5 size-2 shrink-0 rounded-full",
                        event.is_overdue ? "bg-danger-strong" : dots[event.kind],
                      )}
                    />
                    <span>
                      {t(`kinds.${event.kind}`)}
                      {event.is_overdue ? (
                        <span className="text-fg-danger">, {t("overdue")}</span>
                      ) : null}
                    </span>
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <Link
                      href={eventHref(event, role)}
                      className="w-fit max-w-full rounded-sm font-medium break-words text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                    >
                      {event.title ?? event.number ?? t("untitled")}
                    </Link>
                    <p className="text-fg-muted">
                      {[event.number, event.text].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
