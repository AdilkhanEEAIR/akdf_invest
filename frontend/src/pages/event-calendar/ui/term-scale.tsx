"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef } from "react";
import type { CalendarEvent } from "@/entities/calendar-event";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat, useSeen } from "@/shared/lib";
import { Meter, riseStyle, surfaceClass } from "@/shared/ui";
import { dayDate, daysBetween, daysOf } from "../lib/month";
import { place, scaleRows, scaleRuns } from "../lib/scale";
import { eventHref, eventKey, kindBorders, type CalendarRole } from "./event-link";
import { MonthNav } from "./month-nav";

const MONDAY = 1;
const TOO_CLOSE = 3;
const columns = "@min-[48rem]:grid-cols-[18rem_minmax(0,1fr)]";

interface TermScaleProps {
  title: string;
  from: string;
  to: string;
  nextMonth: string;
  today: string;
  events: CalendarEvent[];
  role: CalendarRole;
  onTurn: (step: number) => void;
}

export function TermScale({
  title,
  from,
  to,
  nextMonth,
  today,
  events,
  role,
  onTurn,
}: TermScaleProps) {
  const t = useTranslations("pages.event-calendar");
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  useSeen(ref);
  const short = dateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const monthName = dateTimeFormat(locale, { month: "long", timeZone: "UTC" });
  const inside = today >= from && today <= to;
  const mondays = daysOf(from, to).filter((day) => dayDate(day).getUTCDay() === MONDAY);
  const at = (day: string) => ({ left: `${String(place(day, from, to))}%` });
  const boundary = {
    left: `${String((daysBetween(from, `${nextMonth}-01`) * 100) / (daysBetween(from, to) + 1))}%`,
  };
  const grid = (
    <>
      {mondays.map((day) => (
        <span key={day} className="absolute inset-y-0 w-px bg-line/60" style={at(day)} />
      ))}
      <span className="absolute inset-y-0 w-px bg-line-field/70" style={boundary} />
      {inside ? (
        <span
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-highlight"
          style={at(today)}
        />
      ) : null}
    </>
  );

  return (
    <div className={cn(surfaceClass, "overflow-hidden")}>
      <div className="border-b border-line py-3 pr-3 pl-5 @min-[48rem]:w-72 @min-[48rem]:border-b-0">
        <MonthNav title={title} onTurn={onTurn} />
      </div>
      {events.length === 0 ? (
        <p className="border-t border-line p-5 text-fg-muted">{t("nothing")}</p>
      ) : (
        <div ref={ref} key={from} className="term-scale">
          <div aria-hidden="true" className={cn("grid @min-[48rem]:-mt-17", columns)}>
            <span className="hidden @min-[48rem]:block" />
            <div className="mx-5 h-17">
              <div className="relative h-full text-xs text-fg-muted">
                <span className="absolute top-3 left-0 hidden text-sm @min-[18rem]:inline-block font-medium text-fg first-letter:uppercase">
                  {monthName.format(dayDate(from))}
                </span>
                <span
                  className="absolute top-3 hidden pl-2 text-sm @min-[18rem]:inline-block font-medium text-fg first-letter:uppercase"
                  style={boundary}
                >
                  {monthName.format(dayDate(`${nextMonth}-01`))}
                </span>
                {mondays
                  .filter((day) => !inside || Math.abs(daysBetween(day, today)) >= TOO_CLOSE)
                  .map((day) => (
                    <span
                      key={day}
                      className="absolute bottom-2 hidden -translate-x-1/2 @min-[18rem]:inline-block"
                      style={at(day)}
                    >
                      {Number(day.slice(8))}
                    </span>
                  ))}
                {inside ? (
                  <span
                    className="absolute bottom-0.5 grid size-7 -translate-x-1/2 place-items-center rounded-full bg-highlight font-semibold text-fg-on-highlight"
                    style={at(today)}
                  >
                    {Number(today.slice(8))}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <ul>
            {scaleRows(events).map(({ id, events: own }, index) => {
              const first = own[0];
              if (!first) {
                return null;
              }
              const { left, late } = scaleRuns(own, today, from, to);
              return (
                <li
                  key={id}
                  className={cn(
                    "group relative grid border-t border-line transition-colors duration-(--duration-lift) ease-out hover:bg-page",
                    columns,
                  )}
                  style={riseStyle(index)}
                >
                  <div className="flex min-w-0 flex-col justify-center gap-0.5 px-5 pt-4 @min-[48rem]:min-h-22 @min-[48rem]:py-4">
                    <Link
                      href={eventHref(first, role)}
                      className="font-semibold break-words text-fg transition-colors duration-(--duration-lift) ease-out group-hover:text-fg-brand after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-line-brand"
                    >
                      {first.title ?? first.number ?? t("untitled")}
                    </Link>
                    <ul className="flex flex-col text-sm leading-5 text-fg-muted">
                      {own.map((event) => (
                        <li key={eventKey(event)}>
                          {t(`kinds.${event.kind}`)}, {short.format(dayDate(event.day))}
                          {event.is_overdue ? (
                            <>
                              , <span className="font-semibold text-fg-danger">{t("overdue")}</span>
                            </>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div aria-hidden="true" className="mx-5 min-h-16">
                    <div className="relative h-full">
                      {grid}
                      {late ? (
                        <span
                          className="absolute top-1/2 -translate-y-1/2"
                          style={{ left: `${String(late.from)}%`, width: `${String(late.width)}%` }}
                        >
                          <Meter value={1} tone="bad" order={index} />
                        </span>
                      ) : null}
                      {left ? (
                        <span
                          className="absolute top-1/2 -translate-y-1/2"
                          style={{ left: `${String(left.from)}%`, width: `${String(left.width)}%` }}
                        >
                          <Meter value={1} order={index} />
                        </span>
                      ) : null}
                      {own.map((event) => (
                        <span
                          key={eventKey(event)}
                          className={cn(
                            "term-scale-mark absolute top-1/2 grid size-8 -translate-1/2 place-items-center rounded-full border-[2.5px] bg-surface text-xs font-semibold",
                            event.is_overdue
                              ? "border-data-danger text-fg-danger"
                              : cn("text-fg", kindBorders[event.kind]),
                          )}
                          style={at(event.day)}
                        >
                          {Number(event.day.slice(8))}
                        </span>
                      ))}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
