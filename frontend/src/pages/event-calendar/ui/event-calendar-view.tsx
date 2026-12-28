"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useCalendar } from "@/entities/calendar-event";
import { SubscribeButton } from "@/features/calendar-subscribe";
import { usePathname, useRouter } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
import { Button, ErrorState, PageHeader, Skeleton, surfaceClass, ToggleChip } from "@/shared/ui";
import { dayDate, localDay, monthWeeks, readMonth, shiftMonth } from "../lib/month";
import { EventList } from "./event-list";
import type { CalendarRole } from "./event-link";
import { MonthGrid } from "./month-grid";

export function EventCalendarView({ role }: { role: CalendarRole }) {
  const t = useTranslations("pages.event-calendar");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [today] = useState(() => localDay(new Date()));
  const month = readMonth(searchParams?.get("month"), today);
  const list = searchParams?.get("view") === "list";
  const mine = role === "analyst" && searchParams?.get("mine") === "1";
  const weeks = monthWeeks(month);
  const calendar = useCalendar({
    from: weeks[0]?.[0] ?? `${month}-01`,
    to: weeks.at(-1)?.at(-1) ?? `${month}-28`,
    mine,
  });

  const name = dateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(
    dayDate(`${month}-01`),
  );
  const title = `${name.charAt(0).toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`;
  const inside = calendar.data?.filter((event) => event.day.startsWith(month));
  const late = inside?.filter((event) => event.is_overdue).length ?? 0;
  const lead = inside
    ? inside.length === 0
      ? t("empty")
      : [t("lead", { count: inside.length }), late > 0 ? t("leadOverdue", { count: late }) : null]
          .filter(Boolean)
          .join(", ")
    : undefined;

  const address = (changes: { month?: string; list?: boolean; mine?: boolean }) => {
    const next = { month, list, mine, ...changes };
    const params = new URLSearchParams();
    if (next.month !== today.slice(0, 7)) {
      params.set("month", next.month);
    }
    if (next.list) {
      params.set("view", "list");
    }
    if (next.mine) {
      params.set("mine", "1");
    }
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  const go = (changes: Parameters<typeof address>[0]) => {
    router.push(address(changes), { scroll: false });
  };

  return (
    <>
      <PageHeader title={t("title")} description={lead} actions={<SubscribeButton role={role} />} />
      <div className={cn(surfaceClass, "flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3")}>
        <div className="flex w-full items-center gap-1 @min-[30rem]:w-72">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={t("previous")}
            onClick={() => {
              go({ month: shiftMonth(month, -1) });
            }}
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </Button>
          <p
            aria-live="polite"
            className="min-w-0 flex-1 text-center font-serif text-lg font-semibold text-fg"
          >
            {title}
          </p>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={t("next")}
            onClick={() => {
              go({ month: shiftMonth(month, 1) });
            }}
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </Button>
        </div>
        {month === today.slice(0, 7) ? null : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              go({ month: today.slice(0, 7) });
            }}
          >
            {t("toToday")}
          </Button>
        )}
        <div className="flex flex-wrap items-center gap-2 @min-[48rem]:ml-auto">
          {role === "analyst" ? (
            <ToggleChip
              pressed={mine}
              onPressedChange={(pressed) => {
                go({ mine: pressed });
              }}
            >
              {t("mine")}
            </ToggleChip>
          ) : null}
          <ToggleChip
            pressed={list}
            className="hidden @min-[48rem]:inline-flex"
            onPressedChange={(pressed) => {
              go({ list: pressed });
            }}
          >
            {t("list")}
          </ToggleChip>
        </div>
      </div>
      {calendar.isPending ? (
        <div role="status" aria-busy="true" className="flex flex-col gap-3">
          <span className="sr-only">{t("loading")}</span>
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      ) : null}
      {calendar.isError ? (
        <ErrorState
          error={calendar.error}
          onRetry={() => {
            void calendar.refetch();
          }}
        />
      ) : null}
      {calendar.data && !list ? (
        <div className="hidden @min-[48rem]:block">
          <MonthGrid
            month={month}
            title={title}
            today={today}
            events={calendar.data}
            role={role}
            dayHref={(day) => `${address({ month: day.slice(0, 7), list: true })}#day-${day}`}
          />
        </div>
      ) : null}
      {inside ? (
        <div className={cn(!list && "@min-[48rem]:hidden")}>
          <EventList events={inside} today={today} role={role} />
        </div>
      ) : null}
    </>
  );
}
