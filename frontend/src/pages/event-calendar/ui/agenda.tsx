"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef } from "react";
import type { CalendarEvent } from "@/entities/calendar-event";
import { cn, useSeen } from "@/shared/lib";
import { Button, surfaceClass } from "@/shared/ui";
import { monthTitle } from "../lib/title";
import { AgendaDay } from "./agenda-day";
import type { CalendarRole } from "./event-link";

const UPCOMING_DAYS = 3;

interface AgendaProps {
  month: string;
  nextMonth: string;
  today: string;
  selected: string | null;
  events: CalendarEvent[];
  role: CalendarRole;
  onNext: () => void;
}

export function Agenda({ month, nextMonth, today, selected, events, role, onNext }: AgendaProps) {
  const t = useTranslations("pages.event-calendar");
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  useSeen(ref);
  const own = events.filter((event) => event.day.startsWith(month)).map((event) => event.day);
  const extra = [today, selected ?? today].filter((day) => day.startsWith(month));
  const days = [...new Set([...own, ...extra])].sort();
  const upcoming = [
    ...new Set(events.filter((event) => event.day.startsWith(nextMonth)).map((event) => event.day)),
  ].slice(0, UPCOMING_DAYS);
  const nextTitle = monthTitle(nextMonth, locale);

  if (days.length === 0 && upcoming.length === 0) {
    return <p className={cn(surfaceClass, "p-6 text-fg-muted")}>{t("nothing")}</p>;
  }

  const render = (day: string, index: number, last: boolean) => (
    <AgendaDay
      key={day}
      day={day}
      today={today}
      selected={day === selected}
      last={last}
      order={index}
      events={events.filter((event) => event.day === day)}
      role={role}
    />
  );

  return (
    <div ref={ref} className="time-rail flex min-w-0 flex-col">
      {days.map((day, index) =>
        render(day, index, upcoming.length === 0 && index === days.length - 1),
      )}
      {upcoming.length > 0 ? (
        <>
          <div className="grid gap-x-4 @min-[40rem]:grid-cols-[7.25rem_0.875rem_minmax(0,1fr)]">
            <span aria-hidden="true" className="hidden @min-[40rem]:col-start-2 @min-[40rem]:block">
              <span className="mx-auto block h-full w-0.5 bg-line" />
            </span>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-3 pb-4">
              <h2 className="font-serif text-xl leading-8 font-semibold text-fg">{nextTitle}</h2>
              <Button type="button" variant="link" size="sm" className="px-0" onClick={onNext}>
                {t("openNext")}
              </Button>
            </div>
          </div>
          {upcoming.map((day, index) =>
            render(day, days.length + index, index === upcoming.length - 1),
          )}
        </>
      ) : null}
    </div>
  );
}
