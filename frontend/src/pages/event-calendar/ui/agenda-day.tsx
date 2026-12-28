"use client";

import { useLocale, useTranslations } from "next-intl";
import type { CalendarEvent } from "@/entities/calendar-event";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
import { riseStyle, surfaceClass } from "@/shared/ui";
import { dayDate, daysBetween } from "../lib/month";
import { eventHref, eventKey, kindBorders, type CalendarRole } from "./event-link";

const FAR = 62;

interface AgendaDayProps {
  day: string;
  today: string;
  selected: boolean;
  last: boolean;
  order: number;
  events: CalendarEvent[];
  role: CalendarRole;
}

export function AgendaDay({ day, today, selected, last, order, events, role }: AgendaDayProps) {
  const t = useTranslations("pages.event-calendar");
  const locale = useLocale();
  const date = dayDate(day);
  const number = dateTimeFormat(locale, { day: "numeric", timeZone: "UTC" }).format(date);
  const month = dateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const weekday = dateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(date);
  const distance = daysBetween(today, day);
  const late = events.some((event) => event.is_overdue);
  const isToday = distance === 0;
  const near =
    Math.abs(distance) > FAR
      ? null
      : distance < 0
        ? t("ago", { count: -distance })
        : t("ahead", { count: distance });

  return (
    <section
      id={`day-${day}`}
      aria-labelledby={`title-${day}`}
      className="rise relative grid scroll-mt-24 gap-x-4 gap-y-2 pb-5 @min-[40rem]:grid-cols-[7.25rem_0.875rem_minmax(0,1fr)]"
      style={riseStyle(order)}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 @min-[40rem]:flex-col @min-[40rem]:flex-nowrap @min-[40rem]:pt-3">
        <h3
          id={`title-${day}`}
          className="flex items-baseline gap-3 @min-[40rem]:flex-col @min-[40rem]:gap-0"
        >
          <span className="sr-only">
            {month.format(date)}, {weekday}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "font-serif text-4xl leading-10 font-semibold tabular-nums",
              late ? "text-fg-danger" : distance < 0 ? "text-fg-muted" : "text-fg",
            )}
          >
            {number}
          </span>
          <span aria-hidden="true" className="text-sm leading-5 font-medium text-fg">
            {weekday}
          </span>
        </h3>
        {near ? (
          <p
            className={cn(
              "text-sm leading-5",
              isToday ? "font-semibold text-fg-brand" : "text-fg-muted",
            )}
          >
            {near}
          </p>
        ) : null}
      </div>
      <div aria-hidden="true" className="relative hidden @min-[40rem]:block">
        {last ? null : (
          <>
            <span className="absolute top-8 -bottom-13 left-1/2 w-0.5 -translate-x-1/2 bg-line" />
            {distance < 0 ? (
              <span className="time-rail-fill absolute top-8 -bottom-13 left-1/2 w-0.5 -translate-x-1/2 bg-brand" />
            ) : null}
          </>
        )}
        <span
          className={cn(
            "absolute top-6.5 left-0 size-3.5 rounded-full border-[3px] border-page",
            late
              ? "bg-data-danger"
              : isToday
                ? "bg-highlight"
                : distance < 0
                  ? "bg-brand"
                  : "border-2 border-line-field bg-page",
          )}
        />
      </div>
      <div
        className={cn(
          surfaceClass,
          "flex min-w-0 flex-col overflow-hidden transition-[border-color,box-shadow] duration-(--duration-lift) ease-out",
          selected && "border-line-brand shadow-md",
        )}
      >
        {events.length === 0 ? (
          <p className="flex min-h-19 flex-1 items-center px-5 py-4 text-fg-muted">
            {t("dayEmpty")}
          </p>
        ) : (
          <ul className="flex flex-1 flex-col divide-y divide-line">
            {events.map((event) => (
              <li
                key={eventKey(event)}
                className="group relative flex min-h-19 flex-1 flex-col justify-center gap-x-6 gap-y-1 px-5 py-4 transition-colors duration-(--duration-lift) ease-out hover:bg-page @min-[40rem]:flex-row @min-[40rem]:items-center @min-[40rem]:justify-between"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Link
                    href={eventHref(event, role)}
                    className="text-lg leading-7 font-semibold break-words text-fg transition-colors duration-(--duration-lift) ease-out group-hover:text-fg-brand after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-line-brand"
                  >
                    {event.title ?? event.number ?? t("untitled")}
                  </Link>
                  <p className="text-sm break-words text-fg-muted">
                    {[event.number, event.text].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <p className="flex shrink-0 flex-wrap items-center gap-x-2 text-sm @min-[40rem]:w-40 @min-[40rem]:flex-col @min-[40rem]:items-start">
                  <span className="flex items-center gap-2 text-fg">
                    <span
                      aria-hidden="true"
                      className={cn("size-3 rounded-full border-[3px]", kindBorders[event.kind])}
                    />
                    {t(`kinds.${event.kind}`)}
                  </span>
                  {event.is_overdue ? (
                    <span className="font-semibold text-fg-danger @min-[40rem]:pl-5">
                      {t("overdue")}
                    </span>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
