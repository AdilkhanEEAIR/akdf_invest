"use client";

import { useReducedMotionConfig } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { eventKinds, useCalendar, type EventKind } from "@/entities/calendar-event";
import { SubscribeButton } from "@/features/calendar-subscribe";
import { usePathname, useRouter } from "@/shared/i18n";
import {
  Button,
  ErrorState,
  NativeSelect,
  PageHeader,
  Segmented,
  Skeleton,
  ToggleChip,
} from "@/shared/ui";
import { localDay, monthEnd, readMonth, shiftMonth } from "../lib/month";
import { monthTitle } from "../lib/title";
import { Agenda } from "./agenda";
import type { CalendarRole } from "./event-link";
import { MonthPanel } from "./month-panel";
import { TermScale } from "./term-scale";

const boardKinds: readonly EventKind[] = ["stage", "decision", "exit"];

interface Filters {
  month: string;
  scale: boolean;
  kind: EventKind | null;
  mine: boolean;
}

export function EventCalendarView({ role }: { role: CalendarRole }) {
  const t = useTranslations("pages.event-calendar");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const still = useReducedMotionConfig() === true;
  const [today] = useState(() => localDay(new Date()));
  const [chosen, setChosen] = useState<string | null>(null);
  const [direction, setDirection] = useState(0);
  const kinds = role === "board" ? boardKinds : eventKinds;
  const address = searchParams?.toString() ?? "";
  const [asked, setAsked] = useState<{ from: string; filters: Filters } | null>(null);
  if (asked && asked.from !== address) {
    setAsked(null);
  }
  const filters: Filters =
    asked?.from === address
      ? asked.filters
      : {
          month: readMonth(searchParams?.get("month"), today),
          scale: searchParams?.get("view") === "scale",
          kind: kinds.find((item) => item === searchParams?.get("kind")) ?? null,
          mine: role === "analyst" && searchParams?.get("mine") === "1",
        };
  const { month, scale, kind, mine } = filters;
  const nextMonth = shiftMonth(month, 1);
  const range = { from: `${month}-01`, to: monthEnd(nextMonth) };
  const calendar = useCalendar({ ...range, mine });
  const selected = chosen?.startsWith(month) ? chosen : null;

  useEffect(() => {
    if (chosen) {
      document
        .getElementById(`day-${chosen}`)
        ?.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
    }
  }, [chosen, still]);

  const title = monthTitle(month, locale);
  const events = calendar.data?.filter((event) => !kind || event.kind === kind);
  const inside = events?.filter((event) => event.day.startsWith(month));
  const late = inside?.filter((event) => event.is_overdue).length ?? 0;
  let lead: string | undefined;
  if (inside) {
    lead =
      inside.length === 0
        ? t("empty")
        : [t("lead", { count: inside.length }), late > 0 ? t("leadOverdue", { count: late }) : null]
            .filter(Boolean)
            .join(", ");
  }

  const go = (changes: Partial<Filters>) => {
    const next: Filters = { ...filters, ...changes };
    const params = new URLSearchParams();
    if (next.month !== today.slice(0, 7)) {
      params.set("month", next.month);
    }
    if (next.scale) {
      params.set("view", "scale");
    }
    if (next.kind) {
      params.set("kind", next.kind);
    }
    if (next.mine) {
      params.set("mine", "1");
    }
    const query = params.toString();
    if (query !== address) {
      setAsked({ from: address, filters: next });
    }
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const toToday = () => {
    setDirection(month < today ? 1 : -1);
    setChosen(null);
    go({ month: today.slice(0, 7) });
  };
  const turn = (step: number) => {
    setDirection(step);
    go({ month: shiftMonth(month, step) });
  };

  return (
    <>
      <PageHeader title={t("title")} description={lead} actions={<SubscribeButton role={role} />} />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <Segmented
          label={t("view")}
          value={scale ? "scale" : "agenda"}
          options={[
            { id: "agenda", label: t("agenda") },
            { id: "scale", label: t("scale") },
          ]}
          onChange={(view) => {
            go({ scale: view === "scale" });
          }}
        />
        <div className="flex w-full flex-wrap items-center gap-3 @min-[40rem]:w-auto">
          {scale && !today.startsWith(month) ? (
            <Button type="button" variant="link" size="sm" onClick={toToday}>
              {t("toToday")}
            </Button>
          ) : null}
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
          <NativeSelect
            aria-label={t("kind")}
            className="min-w-0 flex-1 basis-40 @min-[40rem]:w-56 @min-[40rem]:flex-none"
            value={kind ?? ""}
            onChange={(event) => {
              go({ kind: kinds.find((item) => item === event.target.value) ?? null });
            }}
          >
            <option value="">{t("allKinds")}</option>
            {kinds.map((item) => (
              <option key={item} value={item}>
                {t(`kinds.${item}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      {calendar.isPending ? (
        <div role="status" aria-busy="true">
          <span className="sr-only">{t("loading")}</span>
          <Skeleton className="h-[30rem] w-full rounded-xl" />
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
      {events && scale ? (
        <TermScale
          title={title}
          {...range}
          nextMonth={nextMonth}
          today={today}
          events={events}
          role={role}
          onTurn={turn}
        />
      ) : null}
      {events && inside && !scale ? (
        <div className="grid items-start gap-x-8 gap-y-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="@min-[64rem]:sticky @min-[64rem]:top-24 @min-[64rem]:order-last">
            <MonthPanel
              month={month}
              title={title}
              today={today}
              selected={selected}
              direction={direction}
              events={inside}
              onSelect={setChosen}
              onTurn={turn}
              onToday={toToday}
            />
          </div>
          <Agenda
            key={month}
            month={month}
            nextMonth={nextMonth}
            today={today}
            selected={selected}
            events={events}
            role={role}
            onNext={() => {
              turn(1);
            }}
          />
        </div>
      ) : null}
    </>
  );
}
