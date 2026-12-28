"use client";

import { Check, Minus, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { EvaluationResult, RuleResult, RuleValue } from "@/entities/rule-evaluation";
import { localizedName, useSectors } from "@/entities/reference";
import { Button, insetClass, riseStyle, surfaceClass } from "@/shared/ui";
import { cn, countryName, isCountryCode, numberFormat } from "@/shared/lib";
import { ThresholdBar } from "./rule-bars";

const ruleNames = [
  "R-001",
  "R-002",
  "R-003",
  "R-004",
  "R-005",
  "R-006",
  "R-007",
  "R-008",
  "R-009",
] as const;
const LONG_LIST = 6;
const codeNames = ["equity", "loan", "grant"] as const;

function isOneOf<T extends string>(values: readonly T[], value: string): value is T {
  return values.some((item) => item === value);
}

const overallStyles = {
  eligible: { box: "bg-success-soft text-fg-success", icon: Check },
  eligible_with_warnings: { box: "bg-warning-soft text-fg-warning", icon: TriangleAlert },
  not_eligible: { box: "bg-danger-soft text-fg-danger", icon: X },
} as const;

function ruleTone(result: RuleResult): keyof typeof statusStyles {
  if (result.status === "fail") {
    return result.severity === "warning" ? "warning" : "fail";
  }
  return result.status;
}

const statusStyles: Record<"pass" | "fail" | "warning" | "not_applicable", string> = {
  pass: "bg-success-soft text-fg-success",
  fail: "bg-danger-soft text-fg-danger",
  warning: "bg-warning-soft text-fg-warning",
  not_applicable: "bg-sunken text-fg-muted",
};

const statusIcons: Record<keyof typeof statusStyles, LucideIcon> = {
  pass: Check,
  fail: X,
  warning: TriangleAlert,
  not_applicable: Minus,
};

function ratioOf(result: RuleResult): number | null {
  if (typeof result.actual !== "number" || typeof result.threshold !== "number") {
    return null;
  }
  return result.threshold > 0 ? result.actual / result.threshold : null;
}

interface RuleResultsProps {
  evaluation: EvaluationResult;
  animateBars?: boolean;
  brief?: boolean;
  dense?: boolean;
}

export function RuleResults({
  evaluation,
  animateBars = false,
  brief = false,
  dense = false,
}: RuleResultsProps) {
  const t = useTranslations("widgets.rule-results");
  const locale = useLocale();
  const sectors = useSectors();
  const [expanded, setExpanded] = useState(false);
  const passed = evaluation.results.filter((result) => result.status === "pass").length;
  const visible =
    brief && !expanded
      ? evaluation.results.filter((result) => result.status === "fail")
      : evaluation.results;
  const sectorNames = new Map(
    (sectors.data ?? []).map((sector) => [sector.code, localizedName(sector, locale)]),
  );

  const codeLabel = (code: string) => {
    const sector = sectorNames.get(code);
    if (sector) {
      return sector;
    }
    if (isOneOf(codeNames, code)) {
      return t(`codes.${code}`);
    }
    return isCountryCode(code) ? countryName(code, locale) : code;
  };

  const format = (value: RuleValue, unit: RuleResult["unit"]) => {
    if (value === null) {
      return "—";
    }
    if (Array.isArray(value)) {
      if (value.length > LONG_LIST && value.some((code) => sectorNames.has(code))) {
        return t("sectorList", { count: value.length });
      }
      return value.map(codeLabel).join(", ");
    }
    if (typeof value === "string") {
      return codeLabel(value);
    }
    const number = numberFormat(locale, { maximumFractionDigits: 2 }).format(value);
    return unit === "percent" ? `${number}%` : number;
  };

  const overall = overallStyles[evaluation.overall];
  const OverallIcon = overall.icon;

  return (
    <section
      aria-labelledby="rule-results-title"
      className={cn("flex flex-col gap-5", dense && [surfaceClass, "p-5 @min-[40rem]:p-6"])}
    >
      <div className="flex items-center gap-4">
        <span
          className={cn(
            "grid shrink-0 place-items-center rounded-full",
            brief ? "size-10" : "size-14",
            overall.box,
          )}
        >
          <OverallIcon aria-hidden="true" className={brief ? "size-5" : "size-7"} />
        </span>
        <div className="flex flex-col gap-0.5">
          <h2
            id="rule-results-title"
            className="text-xs font-semibold tracking-[0.08em] text-fg-muted uppercase"
          >
            {t("title")}
          </h2>
          <p role="status" className="text-xl font-semibold text-fg">
            {t(`overall.${evaluation.overall}`)}
          </p>
          {brief ? (
            <p className="text-sm text-fg-muted">
              {t("passed", { passed, total: evaluation.results.length })}
            </p>
          ) : null}
        </div>
      </div>
      <ul
        id="rule-results-list"
        className={cn(
          "empty:hidden",
          dense ? "grid gap-3 @min-[40rem]:grid-cols-2" : "flex flex-col",
        )}
      >
        {visible.map((result, index) => {
          const tone = ruleTone(result);
          const StatusIcon = statusIcons[tone];
          const ratio = ratioOf(result);
          if (dense && (tone === "pass" || tone === "not_applicable")) {
            return (
              <li
                key={result.code}
                data-status={tone}
                style={riseStyle(index)}
                className={cn(insetClass, "rise flex flex-col gap-2 text-sm")}
              >
                <span className="flex min-w-0 items-start gap-2 font-semibold text-fg">
                  <StatusIcon
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 size-4 shrink-0",
                      tone === "pass" ? "text-fg-success" : "text-fg-muted",
                    )}
                  />
                  <span className="sr-only">{t(`status.${tone}`)}: </span>
                  {isOneOf(ruleNames, result.code) ? t(`rules.${result.code}`) : result.code}
                </span>
                {result.unit === "flags" ? null : (
                  <span className="pl-6 text-fg-muted tabular-nums">
                    {t("actual")}:{" "}
                    <span className="text-fg">{format(result.actual, result.unit)}</span>
                    {" · "}
                    {t("threshold")}:{" "}
                    <span className="text-fg">{format(result.threshold, result.unit)}</span>
                  </span>
                )}
              </li>
            );
          }
          return (
            <li
              key={result.code}
              className={cn(
                "flex flex-col gap-2",
                dense
                  ? [insetClass, "border-line-brand/45 @min-[40rem]:col-span-2"]
                  : "border-t border-line py-4",
              )}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span
                  data-status={tone}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-medium",
                    statusStyles[tone],
                  )}
                >
                  <StatusIcon aria-hidden="true" className="size-3.5" />
                  {t(`status.${tone}`)}
                </span>
                <p className="font-semibold text-fg">
                  {brief ? null : (
                    <span className="mr-1.5 text-xs font-medium text-fg-muted">{result.code}</span>
                  )}
                  {isOneOf(ruleNames, result.code) ? t(`rules.${result.code}`) : null}
                </p>
              </div>
              <p className="text-sm text-fg">{result.explanation}</p>
              {result.unit === "flags" ? null : (
                <dl className="grid gap-1 text-sm text-fg-muted @min-[40rem]:grid-cols-2">
                  <div>
                    <dt className="inline">{t("actual")}: </dt>
                    <dd className="inline font-medium text-fg tabular-nums">
                      {format(result.actual, result.unit)}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline">{t("threshold")}: </dt>
                    <dd className="inline font-medium text-fg tabular-nums">
                      {format(result.threshold, result.unit)}
                    </dd>
                  </div>
                </dl>
              )}
              {ratio === null ? null : (
                <ThresholdBar ratio={ratio} tone={tone} animate={animateBars} />
              )}
            </li>
          );
        })}
      </ul>
      {brief ? (
        <Button
          type="button"
          variant="link"
          className="h-auto self-start px-0 py-1"
          aria-expanded={expanded}
          aria-controls="rule-results-list"
          onClick={() => {
            setExpanded((value) => !value);
          }}
        >
          {t(expanded ? "hideRules" : "showRules")}
        </Button>
      ) : null}
    </section>
  );
}
