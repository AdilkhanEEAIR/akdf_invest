"use client";

import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { CalendarEvent } from "@/entities/calendar-event";
import { addDays, cn, dateTimeFormat, duration, ease } from "@/shared/lib";
import { Button } from "@/shared/ui";
import { dayDate, isWeekend, monthWeeks } from "../lib/month";
import { eventKey } from "./event-link";
import { MonthNav } from "./month-nav";

const WEEK = 7;
const MARKS = 4;
const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const steps: Partial<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -WEEK,
  ArrowDown: WEEK,
};

type GridStyle = CSSProperties & { "--month-from": string };

interface MonthPanelProps {
  month: string;
  title: string;
  today: string;
  selected: string | null;
  direction: number;
  events: CalendarEvent[];
  onSelect: (day: string) => void;
  onTurn: (step: number) => void;
  onToday: () => void;
}

export function MonthPanel({
  month,
  title,
  today,
  selected,
  direction,
  events,
  onSelect,
  onTurn,
  onToday,
}: MonthPanelProps) {
  const t = useTranslations("pages.event-calendar");
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [animated, setAnimated] = useState(false);
  const long = dateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });
  const full = dateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    weekday: "long",
    timeZone: "UTC",
  });
  const weeks = monthWeeks(month);
  const style: GridStyle = { "--month-from": `${String(direction * 24)}px` };
  const entry =
    [focused, selected, today, events[0]?.day].find((day) => day?.startsWith(month)) ??
    `${month}-01`;

  const move = (event: KeyboardEvent) => {
    const step = steps[event.key];
    if (step === undefined) {
      return;
    }
    event.preventDefault();
    const next = addDays(entry, step);
    if (next.startsWith(month)) {
      setFocused(next);
      ref.current?.querySelector<HTMLElement>(`[data-day="${next}"] button`)?.focus();
    }
  };

  return (
    <div className="flex flex-col gap-3 overflow-hidden rounded-xl bg-inverse px-3 py-5 text-fg-on-inverse @min-[18rem]:px-5 ring-1 ring-line">
      <div className="-mr-2">
        <MonthNav title={title} onTurn={onTurn} inverse />
      </div>
      <div
        key={month}
        ref={ref}
        role="grid"
        aria-label={title}
        style={style}
        onKeyDown={move}
        className="month-enter flex flex-col gap-1"
      >
        <div role="row" className="grid grid-cols-7!">
          {weekdays.map((weekday, index) => (
            <span
              key={weekday}
              role="columnheader"
              aria-label={long.format(dayDate(weeks[0]?.[index] ?? today))}
              className="pb-1.5 text-center text-xs font-medium [overflow-wrap:normal]! text-fg-on-inverse-muted"
            >
              {t(`weekdays.${weekday}`)}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0]} role="row" className="grid grid-cols-7!">
            {week.map((day) => {
              if (!day.startsWith(month)) {
                return <span key={day} role="gridcell" />;
              }
              const own = events.filter((event) => event.day === day);
              const active = day === selected;
              return (
                <div
                  key={day}
                  role="gridcell"
                  data-day={day}
                  aria-selected={active}
                  className="flex justify-center"
                >
                  <button
                    type="button"
                    tabIndex={day === entry ? 0 : -1}
                    aria-current={day === today ? "date" : undefined}
                    aria-label={t("dayLabel", {
                      date: full.format(dayDate(day)),
                      count: own.length,
                    })}
                    onClick={(event) => {
                      setAnimated(event.detail > 0);
                      setFocused(day);
                      onSelect(day);
                    }}
                    className={cn(
                      "relative flex h-11 w-full max-w-14 cursor-pointer items-center justify-center rounded-lg text-xs tabular-nums transition @min-[18rem]:text-sm-[background-color,color,scale] duration-(--duration-base) ease-out focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-fg-on-inverse active:scale-[0.94] motion-reduce:active:scale-100",
                      !active && "hover:bg-fg-on-inverse/12",
                      !active && own.length > 0 && "bg-fg-on-inverse/10",
                      day === today && "ring-[1.5px] ring-highlight ring-inset",
                      active
                        ? "font-semibold text-inverse"
                        : own.length > 0
                          ? "font-semibold text-fg-on-inverse"
                          : isWeekend(day)
                            ? "text-fg-on-inverse/65 large:text-fg-on-inverse"
                            : "text-fg-on-inverse/90",
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId="calendar-day"
                        aria-hidden="true"
                        className="absolute inset-0 rounded-lg bg-fg-on-inverse"
                        transition={{
                          duration: animated ? duration.medium : 0,
                          ease: ease.inOut,
                        }}
                      />
                    ) : null}
                    <span className="relative [overflow-wrap:normal]!">{Number(day.slice(8))}</span>
                    {own.length > 0 ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-1.5 flex justify-center gap-[3px]"
                      >
                        {own.slice(0, MARKS).map((event) => (
                          <span
                            key={eventKey(event)}
                            className={cn(
                              "h-[3px] w-[5px] rounded-full",
                              active
                                ? "bg-inverse"
                                : event.is_overdue
                                  ? "bg-fg-on-inverse-danger"
                                  : "bg-highlight",
                            )}
                          />
                        ))}
                      </span>
                    ) : null}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {today.startsWith(month) ? null : (
        <Button type="button" variant="onDarkOutline" size="sm" onClick={onToday}>
          {t("toToday")}
        </Button>
      )}
    </div>
  );
}
