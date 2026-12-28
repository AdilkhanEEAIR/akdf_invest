"use client";

import { CircleCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  indicatorNames,
  type ClassificationResult,
  type ExtractionResult,
  type SummaryResult,
} from "@/entities/ai-analysis";
import { localizedName, useSectors } from "@/entities/reference";
import { cn } from "@/shared/lib";
import { insetClass } from "@/shared/ui";
import { formatValue } from "./format";

const severityStyles = {
  low: "bg-sunken text-fg-muted",
  medium: "bg-warning-soft text-fg-warning",
  high: "bg-danger-soft text-fg-danger",
} as const;

const categories = [
  "defense_dual_use",
  "gambling",
  "forced_or_child_labor",
  "political_parties",
] as const;

function isCategory(value: string): value is (typeof categories)[number] {
  return categories.some((item) => item === value);
}

export function SummaryView({ result }: { result: SummaryResult }) {
  const t = useTranslations("widgets.ai-analysis-panel.summary");
  return (
    <div className="flex flex-col gap-4 text-sm">
      <p className="text-base leading-relaxed whitespace-pre-line">{result.summary}</p>
      {result.strengths.length > 0 ? (
        <div className={insetClass}>
          <h4 className="mb-3 font-semibold text-fg">{t("strengths")}</h4>
          <ul className="flex flex-col gap-2">
            {result.strengths.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CircleCheck
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-fg-success"
                />
                <span className="min-w-0">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {result.weaknesses.length > 0 ? (
        <div className={insetClass}>
          <h4 className="mb-3 font-semibold text-fg">{t("weaknesses")}</h4>
          <ul className="space-y-2">
            {result.weaknesses.map((item) => (
              <li key={item.text} className="flex flex-wrap items-start gap-2">
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-medium",
                    severityStyles[item.severity],
                  )}
                >
                  {t(`severity.${item.severity}`)}
                </span>
                <span className="flex-1">{item.text}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {result.questions.length > 0 ? (
        <div className={insetClass}>
          <h4 className="mb-3 font-semibold text-fg">{t("questions")}</h4>
          <ol className="list-decimal space-y-1 pl-5">
            {result.questions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}

export function ClassificationView({ result }: { result: ClassificationResult | null }) {
  const t = useTranslations("widgets.ai-analysis-panel.classification");
  const locale = useLocale();
  const sectors = useSectors();
  const sectorName = (code: string | null) => {
    const sector = (sectors.data ?? []).find((item) => item.code === code);
    return sector ? localizedName(sector, locale) : code;
  };

  if (result === null) {
    return <p className="text-sm">{t("notChecked")}</p>;
  }
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        {result.sector_code
          ? t("sector", {
              sector: sectorName(result.sector_code) ?? "",
              confidence: Math.round(result.sector_confidence * 100),
            })
          : t("sectorUnknown")}
        {result.matches_form === false
          ? ` ${t("formDiffers", { sector: sectorName(result.form_sector_code) ?? "" })}`
          : null}
      </p>
      {result.signals.length === 0 ? (
        <p>{t("noSignals")}</p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label={t("signals")}>
          {result.signals.map((signal) => (
            <li
              key={`${signal.category}-${signal.quote}`}
              className="rounded-xl bg-warning-soft p-4 text-fg-warning"
            >
              <p className="font-medium">
                {isCategory(signal.category) ? t(`categories.${signal.category}`) : signal.category}
                {" · "}
                {t("needsReview")}
              </p>
              <blockquote className="mt-1 italic">«{signal.quote}»</blockquote>
              {signal.verified ? null : <p className="mt-1 text-xs">{t("quoteNotFound")}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ExtractionView({ result }: { result: ExtractionResult }) {
  const t = useTranslations("widgets.ai-analysis-panel.extraction");
  const locale = useLocale();
  return (
    <dl className="grid gap-3 text-sm">
      {indicatorNames.map((name) => {
        const indicator = result.indicators[name];
        const value = indicator ? formatValue(name, indicator.value, locale, indicator.unit) : null;
        return (
          <div
            key={name}
            className="grid gap-1 border-b pb-3 last:border-b-0 @min-[40rem]:grid-cols-3"
          >
            <dt className="text-fg-muted">{t(`fields.${name}`)}</dt>
            <dd className="@min-[40rem]:col-span-2">
              {value === null || !indicator ? (
                <span className="text-fg-muted">{t("notFound")}</span>
              ) : (
                <div className="flex flex-col gap-1">
                  <span className="font-medium">{value}</span>
                  {indicator.quote ? (
                    <blockquote className="text-fg-muted italic">
                      «{indicator.quote}»
                      {indicator.page ? ` ${t("page", { page: indicator.page })}` : ""}
                    </blockquote>
                  ) : null}
                  {indicator.verified ? null : (
                    <span className="text-xs text-fg-warning">{t("quoteNotFound")}</span>
                  )}
                  {result.conflicts.includes(name) ? (
                    <span className="text-xs text-fg-warning">{t("conflict")}</span>
                  ) : null}
                </div>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
