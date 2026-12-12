"use client";

import { useLocale, useTranslations } from "next-intl";
import type { EvaluationResult, RuleResult, RuleValue } from "@/entities/rule-evaluation";
import { localizedName, useSectors } from "@/entities/reference";
import { cn, countryName, isCountryCode } from "@/shared/lib";

const ruleNames = ["R-001", "R-002", "R-003", "R-004", "R-005", "R-006"] as const;
const codeNames = ["equity", "loan", "grant"] as const;

function isOneOf<T extends string>(values: readonly T[], value: string): value is T {
  return values.some((item) => item === value);
}

const overallStyles = {
  eligible: "border-emerald-600/40 bg-emerald-50 text-emerald-900",
  eligible_with_warnings: "border-amber-500/40 bg-amber-50 text-amber-900",
  not_eligible: "border-destructive/40 bg-red-50 text-red-900",
} as const;

function ruleTone(result: RuleResult): keyof typeof statusStyles {
  if (result.status === "fail") {
    return result.severity === "warning" ? "warning" : "fail";
  }
  return result.status;
}

const statusStyles = {
  pass: "bg-emerald-100 text-emerald-900",
  fail: "bg-red-100 text-red-900",
  warning: "bg-amber-100 text-amber-900",
  not_applicable: "bg-muted text-muted-foreground",
} as const;

interface RuleResultsProps {
  evaluation: EvaluationResult;
}

export function RuleResults({ evaluation }: RuleResultsProps) {
  const t = useTranslations("widgets.rule-results");
  const locale = useLocale();
  const sectors = useSectors();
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
      return value.map(codeLabel).join(", ");
    }
    if (typeof value === "string") {
      return codeLabel(value);
    }
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
    return unit === "percent" ? `${number}%` : number;
  };

  return (
    <section aria-labelledby="rule-results-title" className="flex flex-col gap-4">
      <h2 id="rule-results-title" className="text-xl font-semibold tracking-tight">
        {t("title")}
      </h2>
      <p
        role="status"
        className={cn("rounded-lg border p-4 font-medium", overallStyles[evaluation.overall])}
      >
        {t(`overall.${evaluation.overall}`)}
      </p>
      <ul className="flex flex-col gap-3">
        {evaluation.results.map((result) => {
          const tone = ruleTone(result);
          return (
            <li key={result.code} className="rounded-lg border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  <span className="font-mono text-sm text-muted-foreground">{result.code}</span>{" "}
                  {isOneOf(ruleNames, result.code) ? t(`rules.${result.code}`) : null}
                </p>
                <span
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-medium",
                    statusStyles[tone],
                  )}
                >
                  {t(`status.${tone}`)}
                </span>
              </div>
              <p className="mt-2 text-sm">{result.explanation}</p>
              {result.unit === "flags" ? null : (
                <dl className="mt-2 grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
                  <div>
                    <dt className="inline">{t("actual")}: </dt>
                    <dd className="inline text-foreground">{format(result.actual, result.unit)}</dd>
                  </div>
                  <div>
                    <dt className="inline">{t("threshold")}: </dt>
                    <dd className="inline text-foreground">
                      {format(result.threshold, result.unit)}
                    </dd>
                  </div>
                </dl>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
