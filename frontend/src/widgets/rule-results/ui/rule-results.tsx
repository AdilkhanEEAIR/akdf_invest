"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { EvaluationResult, RuleResult, RuleValue } from "@/entities/rule-evaluation";
import { localizedName, useSectors } from "@/entities/reference";
import { Button, tileClass, Mark, Meter, riseStyle, StateGlyph, surfaceClass } from "@/shared/ui";
import { cn, countryName, isCountryCode, numberFormat } from "@/shared/lib";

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

const overallLooks = {
  eligible: { tone: "good", state: "done" },
  eligible_with_warnings: { tone: "warning", state: "attention" },
  not_eligible: { tone: "bad", state: "failed" },
} as const;

const barTones = {
  pass: "good",
  fail: "bad",
  warning: "warning",
  not_applicable: "muted",
} as const;

const statusTones = {
  pass: "good",
  fail: "bad",
  warning: "warning",
  not_applicable: "none",
} as const;

function ruleTone(result: RuleResult): keyof typeof statusTones {
  if (result.status === "fail") {
    return result.severity === "warning" ? "warning" : "fail";
  }
  return result.status;
}

function ratioOf(result: RuleResult): number | null {
  if (typeof result.actual !== "number" || typeof result.threshold !== "number") {
    return null;
  }
  return result.threshold > 0 ? result.actual / result.threshold : null;
}

interface RuleResultsProps {
  evaluation: EvaluationResult;
  brief?: boolean;
  dense?: boolean;
}

function isQuiet(result: RuleResult): boolean {
  const tone = ruleTone(result);
  return tone === "pass" || tone === "not_applicable";
}

export function RuleResults({ evaluation, brief = false, dense = false }: RuleResultsProps) {
  const t = useTranslations("widgets.rule-results");
  const locale = useLocale();
  const sectors = useSectors();
  const [expanded, setExpanded] = useState(false);
  const passed = evaluation.results.filter((result) => result.status === "pass").length;
  const visible =
    brief && !expanded
      ? evaluation.results.filter((result) => result.status === "fail")
      : evaluation.results;
  const quiet = visible.filter(isQuiet);
  const lone = quiet.length % 2 === 1 ? quiet.at(-1) : undefined;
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

  return (
    <section
      aria-labelledby="rule-results-title"
      className={cn(
        "flex flex-col gap-5",
        (dense || brief) && [surfaceClass, "p-5 @min-[40rem]:p-6"],
      )}
    >
      <div className="flex items-center gap-4">
        <StateGlyph {...overallLooks[evaluation.overall]} className="size-10" />
        <div className="flex flex-col gap-0.5">
          <h2 id="rule-results-title" className="text-sm text-fg-muted">
            {t("title")}
          </h2>
          <p role="status" className="font-serif text-xl leading-7 font-semibold text-fg">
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
          dense ? "grid grid-flow-row-dense gap-3 @min-[40rem]:grid-cols-2" : "flex flex-col",
          brief && "gap-3",
        )}
      >
        {visible.map((result, index) => {
          const tone = ruleTone(result);
          const ratio = ratioOf(result);
          if (dense && isQuiet(result)) {
            return (
              <li
                key={result.code}
                data-status={tone}
                style={riseStyle(index)}
                className={cn(
                  tileClass,
                  "rise flex flex-col gap-2 text-sm",
                  result === lone && "@min-[40rem]:col-span-2",
                )}
              >
                <span className="flex min-w-0 items-start gap-2 font-semibold text-fg">
                  <StateGlyph tone={statusTones[tone]} state={tone === "pass" ? "done" : 0} />
                  <span className="sr-only">{t(`status.${tone}`)}: </span>
                  {isOneOf(ruleNames, result.code) ? t(`rules.${result.code}`) : result.code}
                </span>
                {result.unit === "flags" ? null : (
                  <span className="pl-6 text-fg-muted">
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
                dense || brief
                  ? [tileClass, "@min-[40rem]:col-span-2"]
                  : "border-t border-line py-4",
              )}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Mark tone={statusTones[tone]} status={tone}>
                  {t(`status.${tone}`)}
                </Mark>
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
                    <dd className="inline font-medium text-fg">
                      {format(result.actual, result.unit)}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline">{t("threshold")}: </dt>
                    <dd className="inline font-medium text-fg">
                      {format(result.threshold, result.unit)}
                    </dd>
                  </div>
                </dl>
              )}
              {ratio === null ? null : <Meter value={ratio} tone={barTones[tone]} order={index} />}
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
