"use client";

import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Slider } from "radix-ui";
import { useMemo, useState } from "react";
import { cn, numberFormat } from "@/shared/lib";
import { CountUp } from "./count-up";
import { INTRO_EASE, useIntro } from "./use-intro";

export type FinancingType = "equity" | "loan" | "grant";
type Party = "fund" | "company";

const LOWEST_COST = 100_000;
const MAX_COST = 5_000_000;
const COST_STEP = 50_000;
const START_COST = 1_000_000;
const CENTER = 110;
const RADIUS = 84;
const GAP = 0.006;
const TICKS = Array.from({ length: 40 }, (_, index) => {
  const angle = (index / 40) * 2 * Math.PI - Math.PI / 2;
  const outer = index % 4 === 0 ? 108 : 104;
  return {
    index,
    x1: CENTER + 101 * Math.cos(angle),
    y1: CENTER + 101 * Math.sin(angle),
    x2: CENTER + outer * Math.cos(angle),
    y2: CENTER + outer * Math.sin(angle),
  };
});

function costRange(share: number, minAmount: number | null): { min: number; max: number } {
  const entry = minAmount !== null && share > 0 ? (minAmount * 100) / share : LOWEST_COST;
  const min = Math.ceil(entry / COST_STEP) * COST_STEP;
  return { min, max: Math.max(MAX_COST, min * 2) };
}

function Arc({
  party,
  part,
  offset,
  delay,
  focus,
  play,
  still,
  color,
  onFocus,
}: {
  party: Party;
  part: number;
  offset: number;
  delay: number;
  focus: Party | null;
  play: boolean;
  still: boolean;
  color: string;
  onFocus: (party: Party | null) => void;
}) {
  return (
    <g transform={`rotate(${String(-90 + offset * 360)} ${String(CENTER)} ${String(CENTER)})`}>
      <motion.circle
        cx={CENTER}
        cy={CENTER}
        r={RADIUS}
        fill="none"
        stroke={color}
        className="cursor-pointer"
        initial={{ pathLength: 0, strokeWidth: 22, opacity: 1 }}
        animate={{
          pathLength: play ? Math.max(part - GAP, 0) : 0,
          strokeWidth: focus === party ? 30 : 22,
          opacity: focus !== null && focus !== party ? 0.35 : 1,
        }}
        transition={{
          pathLength: {
            duration: still ? 0 : 0.8,
            delay: still ? 0 : delay,
            ease: INTRO_EASE,
          },
          default: { duration: still ? 0 : 0.18, ease: INTRO_EASE },
        }}
        onPointerEnter={() => {
          onFocus(party);
        }}
        onPointerLeave={() => {
          onFocus(null);
        }}
      />
    </g>
  );
}

function PartyLabel({
  party,
  name,
  share,
  value,
  swatch,
  focus,
  play,
  still,
  format,
  onFocus,
}: {
  party: Party;
  name: string;
  share: string;
  value: number;
  swatch: string;
  focus: Party | null;
  play: boolean;
  still: boolean;
  format: (value: number) => string;
  onFocus: (party: Party | null) => void;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1 transition-opacity duration-(--duration-base) ease-(--ease-out)",
        party === "company" && "items-end text-right",
        focus !== null && focus !== party && "opacity-45",
      )}
      onPointerEnter={() => {
        onFocus(party);
      }}
      onPointerLeave={() => {
        onFocus(null);
      }}
    >
      <span aria-hidden="true" className={cn("mb-1 h-0.5 w-10 rounded-full", swatch)} />
      <span className="text-sm">
        {name} <span className="text-fg-on-inverse-muted">{share}</span>
      </span>
      <span className="font-serif text-xl font-semibold tabular-nums">
        <CountUp value={value} format={format} play={play} still={still} />
      </span>
    </div>
  );
}

export function DealPanel({
  share,
  currency,
  minAmount,
  maxAmount,
  financing,
  financingNote,
  shareNote,
}: {
  share: number;
  currency: string;
  minAmount: number | null;
  maxAmount: number | null;
  financing: FinancingType[];
  financingNote?: string | undefined;
  shareNote?: string | undefined;
}) {
  const t = useTranslations("widgets.fund-conditions.deal");
  const tf = useTranslations("widgets.fund-conditions.financing");
  const locale = useLocale();
  const { ref, play, still } = useIntro<HTMLDivElement>();
  const range = costRange(share, minAmount);
  const [chosen, setChosen] = useState(START_COST);
  const cost = Math.min(Math.max(chosen, range.min), range.max);
  const [focus, setFocus] = useState<Party | null>(null);
  const money = useMemo(() => {
    const formatter = numberFormat(locale, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    });
    return (value: number) => formatter.format(value);
  }, [locale, currency]);
  const compact = useMemo(
    () =>
      numberFormat(locale, {
        style: "currency",
        currency,
        notation: "compact",
        maximumFractionDigits: 1,
      }),
    [locale, currency],
  );

  const limit = Math.min(Math.max(share, 0), 100) / 100;
  const fund = Math.round(Math.min(cost * limit, maxAmount ?? Number.POSITIVE_INFINITY));
  const company = cost - fund;
  const fundPart = fund / cost;
  const companyPart = 1 - fundPart;
  const companyShare = Math.round((1 - limit) * 1000) / 10;
  const shown = focus ?? "fund";
  const terms = [
    ...financing.map((type) => ({ type, allowed: true })),
    ...(financing.includes("loan") ? [] : [{ type: "loan" as const, allowed: false }]),
  ];

  return (
    <div
      ref={ref}
      className="grid gap-10 rounded-3xl bg-inverse p-6 text-fg-on-inverse @min-[40rem]:p-10 @min-[64rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @min-[64rem]:items-center @min-[64rem]:gap-16"
    >
      <div className="flex flex-col gap-7">
        <h3 className="font-serif text-2xl font-semibold">{t("heading")}</h3>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-fg-on-inverse-muted">{t("cost")}</p>
          <p className="font-serif text-4xl font-semibold tabular-nums @min-[40rem]:text-5xl">
            {money(cost)}
          </p>
          <Slider.Root
            min={range.min}
            max={range.max}
            step={COST_STEP}
            value={[cost]}
            onValueChange={(values) => {
              const next = values[0];
              if (next !== undefined) {
                setChosen(next);
              }
            }}
            className="relative mt-2 flex h-8 w-full touch-none items-center select-none"
          >
            <Slider.Track className="relative h-1.5 grow overflow-hidden rounded-full bg-fg-on-inverse/15">
              <Slider.Range className="absolute h-full rounded-full bg-highlight" />
            </Slider.Track>
            <Slider.Thumb
              aria-label={t("cost")}
              aria-valuetext={money(cost)}
              className="block size-6 cursor-grab rounded-full bg-highlight shadow-[0_0_0_6px_color-mix(in_oklab,var(--bg-highlight)_25%,transparent)] transition-[scale,box-shadow] duration-(--duration-fast) ease-(--ease-out) hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-fg-on-inverse active:scale-95 active:cursor-grabbing"
            />
          </Slider.Root>
          <div className="flex justify-between text-xs text-fg-on-inverse-muted tabular-nums">
            <span>{compact.format(range.min)}</span>
            <span>{compact.format(range.max)}</span>
          </div>
          {minAmount !== null && maxAmount !== null ? (
            <p className="text-sm">
              {t("limits", { min: compact.format(minAmount), max: compact.format(maxAmount) })}
            </p>
          ) : null}
        </div>
        <dl className="flex flex-col gap-2.5">
          {terms.map((term) => (
            <div key={term.type} className="flex items-baseline gap-3">
              <dt className={term.allowed ? undefined : "text-fg-on-inverse-muted"}>
                {tf(term.type)}
              </dt>
              <span
                aria-hidden="true"
                className="flex-1 -translate-y-1 border-b border-dotted border-fg-on-inverse/35"
              />
              <dd
                className={
                  term.allowed ? "font-semibold text-highlight" : "text-fg-on-inverse-muted"
                }
              >
                {term.allowed ? t("yes") : t("no")}
              </dd>
            </div>
          ))}
        </dl>
        {financingNote ? <p className="text-sm text-fg-on-inverse-muted">{financingNote}</p> : null}
        <p className="text-xs text-fg-on-inverse-muted/80">{t("example")}</p>
      </div>
      <div className="flex flex-col items-center gap-6">
        <div className="relative w-full max-w-[20rem]">
          <svg viewBox="0 0 220 242" aria-hidden="true" className="w-full overflow-visible">
            {TICKS.map((tick) => (
              <line
                key={tick.index}
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
                stroke="currentColor"
                strokeWidth="1"
                className="text-fg-on-inverse/30"
              />
            ))}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              fill="none"
              stroke="currentColor"
              strokeWidth="22"
              className="text-fg-on-inverse/10"
            />
            <Arc
              party="company"
              part={companyPart}
              offset={0}
              delay={0}
              focus={focus}
              play={play}
              still={still}
              color="var(--text-highlight)"
              onFocus={setFocus}
            />
            <Arc
              party="fund"
              part={fundPart}
              offset={companyPart}
              delay={0.4}
              focus={focus}
              play={play}
              still={still}
              color="var(--text-on-inverse-muted)"
              onFocus={setFocus}
            />
            <line
              x1={CENTER}
              y1="176"
              x2={CENTER}
              y2="218"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="pointer-events-none"
            />
            <text
              x={CENTER}
              y="236"
              textAnchor="middle"
              className="fill-fg-on-inverse-muted text-[11px] font-semibold"
            >
              {t("half")}
            </text>
          </svg>
          <p
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 flex aspect-square flex-col items-center justify-center gap-1 text-center"
          >
            <span className="font-serif text-2xl font-semibold tabular-nums @min-[40rem]:text-3xl">
              <CountUp
                value={shown === "company" ? company : fund}
                format={money}
                play={play}
                still={still}
              />
            </span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={shown}
                className="max-w-[8.5rem] text-xs text-fg-on-inverse-muted"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: still ? 0 : 0.15, ease: INTRO_EASE }}
              >
                {shown === "company" ? t("companyInvests") : t("fundInvests")}
              </motion.span>
            </AnimatePresence>
          </p>
        </div>
        <div className="grid w-full max-w-sm grid-cols-2 gap-6">
          <PartyLabel
            party="fund"
            name={t("fund")}
            share={t("fundShare", { value: share })}
            value={fund}
            swatch="bg-fg-on-inverse-muted"
            focus={focus}
            play={play}
            still={still}
            format={money}
            onFocus={setFocus}
          />
          <PartyLabel
            party="company"
            name={t("company")}
            share={t("companyShare", { value: companyShare })}
            value={company}
            swatch="bg-highlight"
            focus={focus}
            play={play}
            still={still}
            format={money}
            onFocus={setFocus}
          />
        </div>
        {shareNote ? (
          <p className="w-full max-w-sm text-sm text-fg-on-inverse-muted">{shareNote}</p>
        ) : null}
      </div>
    </div>
  );
}
