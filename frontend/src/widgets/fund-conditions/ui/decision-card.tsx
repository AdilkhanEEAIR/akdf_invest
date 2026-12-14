"use client";

import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { cn } from "@/shared/lib";
import { ConditionCard } from "./condition-card";
import { addMonths, dayDiff, useToday } from "./dates";
import { INTRO_EASE, useIntro } from "./use-intro";

interface Day {
  key: string;
  date: Date | null;
  offset: number;
}

function monthDays(year: number, month: number, start: Date): Day[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const length = new Date(year, month + 1, 0).getDate();
  return [
    ...Array.from({ length: lead }, (_, index) => ({
      key: `blank-${String(index)}`,
      date: null,
      offset: 0,
    })),
    ...Array.from({ length }, (_, index) => {
      const date = new Date(year, month, index + 1);
      return { key: String(index + 1), date, offset: dayDiff(start, date) };
    }),
  ];
}

function Calendar({
  today,
  deadline,
  total,
  play,
  still,
  hovered,
  onHover,
}: {
  today: Date;
  deadline: Date;
  total: number;
  play: boolean;
  still: boolean;
  hovered: number | null;
  onHover: (offset: number | null) => void;
}) {
  const locale = useLocale();
  const monthName = useMemo(() => new Intl.DateTimeFormat(locale, { month: "long" }), [locale]);
  const weekdays = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
    return Array.from({ length: 7 }, (_, index) => format.format(new Date(2024, 0, 1 + index)));
  }, [locale]);
  const span =
    (deadline.getFullYear() - today.getFullYear()) * 12 +
    deadline.getMonth() -
    today.getMonth() +
    1;
  const step = Math.min(0.02, 0.8 / Math.max(total, 1));

  return (
    <div
      aria-hidden="true"
      className="mt-8 grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-5 gap-y-6"
      onPointerLeave={() => {
        onHover(null);
      }}
    >
      {Array.from({ length: span }, (_, index) => {
        const first = new Date(today.getFullYear(), today.getMonth() + index, 1);
        const name = monthName.format(first);
        return (
          <div key={index} className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-fg first-letter:uppercase">{name}</span>
            <div className="grid grid-cols-7 gap-0.5 text-center text-[0.6875rem] tabular-nums">
              {weekdays.map((weekday, position) => (
                <span key={position} className="pb-1 text-fg-muted">
                  {weekday}
                </span>
              ))}
              {monthDays(first.getFullYear(), first.getMonth(), today).map((day) => {
                if (day.date === null) {
                  return <span key={day.key} />;
                }
                const submit = day.offset === 0;
                const decision = day.offset === total;
                const waiting = day.offset > 0 && day.offset < total;
                const inside = day.offset >= 0 && day.offset <= total;
                return (
                  <span
                    key={day.key}
                    className={cn(
                      "relative grid aspect-square place-items-center rounded-md",
                      inside ? "cursor-default" : "text-fg-muted/50",
                      hovered === day.offset && inside && "ring-1 ring-line-brand",
                    )}
                    onPointerEnter={() => {
                      onHover(inside ? day.offset : null);
                    }}
                  >
                    {inside ? (
                      <motion.span
                        className={cn(
                          "absolute inset-0",
                          submit && "rounded-md bg-brand",
                          waiting && "rounded-md bg-brand/12",
                          decision && "rounded-full bg-highlight",
                        )}
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={play ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.5 }}
                        transition={{
                          duration: still ? 0 : decision ? 0.45 : 0.25,
                          delay: still ? 0 : 0.1 + day.offset * step,
                          ease: INTRO_EASE,
                        }}
                      />
                    ) : null}
                    <span
                      className={cn(
                        "relative",
                        submit && "font-semibold text-fg-on-brand",
                        decision && "font-semibold text-fg-on-highlight",
                      )}
                    >
                      {day.date.getDate()}
                    </span>
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DecisionCard({ months, note }: { months: number; note?: string | undefined }) {
  const t = useTranslations("widgets.fund-conditions.decision");
  const locale = useLocale();
  const { ref, play, still } = useIntro<HTMLDivElement>();
  const today = useToday();
  const [hovered, setHovered] = useState<number | null>(null);
  const deadline = today ? addMonths(today, months) : null;
  const total = today && deadline ? dayDiff(today, deadline) : 0;
  const shortDate = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long" });
  const fullDate = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const hoveredDate =
    today && hovered !== null && hovered > 0 && hovered < total
      ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + hovered)
      : null;

  return (
    <ConditionCard ref={ref} title={t("heading")} value={t("value", { value: months })}>
      {today && deadline ? (
        <>
          <Calendar
            today={today}
            deadline={deadline}
            total={total}
            play={play}
            still={still}
            hovered={hovered}
            onHover={setHovered}
          />
          <div className="mt-4 flex min-h-10 flex-wrap items-start justify-between gap-x-4 gap-y-1 text-sm">
            {hoveredDate ? (
              <span className="text-fg">
                {t("dayOfWait", {
                  date: shortDate.format(hoveredDate),
                  value: dayDiff(today, hoveredDate),
                  total,
                })}
              </span>
            ) : (
              <>
                <span className={hovered === 0 ? "font-semibold text-fg" : "text-fg-muted"}>
                  {t("submit", { date: shortDate.format(today) })}
                </span>
                <span
                  className={cn(
                    "font-semibold text-fg-brand",
                    hovered === total && "underline underline-offset-4",
                  )}
                >
                  {t("result", { date: fullDate.format(deadline) })}
                </span>
              </>
            )}
          </div>
        </>
      ) : null}
      {note ? <p className="mt-4 text-sm text-fg-muted">{note}</p> : null}
    </ConditionCard>
  );
}
