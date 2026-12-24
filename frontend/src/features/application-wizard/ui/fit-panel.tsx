"use client";

import { Check, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn, numberFormat } from "@/shared/lib";
import type { RuleHint } from "../model/rule-hints";
import { AsideTitle } from "./step-shell";

export function FitPanel({ hints }: { hints: RuleHint[] }) {
  const t = useTranslations("features.application-wizard.fit");
  const locale = useLocale();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const number = numberFormat(locale, { maximumFractionDigits: 2 });
  const passed = hints.filter((hint) => hint.passed).length;

  const value = (hint: RuleHint): string | null => {
    if (hint.actual === null) {
      return null;
    }
    if (hint.code === "amount") {
      return money.format(hint.actual);
    }
    if (hint.code === "term") {
      return t("months", { count: hint.actual });
    }
    return `${number.format(hint.actual)}%`;
  };

  const note = (hint: RuleHint): string => {
    const min = hint.min ?? 0;
    const max = hint.max ?? 0;
    switch (hint.code) {
      case "type":
        return t(hint.passed ? "type.pass" : "type.fail");
      case "share":
        return hint.passed
          ? t("share.pass", { max: number.format(max) })
          : t("share.fail", { max: number.format(max), gap: money.format(hint.gap) });
      case "own":
        return hint.passed
          ? t("own.pass", { min: number.format(min) })
          : t("own.fail", { min: number.format(min), gap: money.format(hint.gap) });
      case "term":
        return hint.passed ? t("term.pass", { max }) : t("term.fail", { max, gap: hint.gap });
      case "amount":
        if (hint.side === "min") {
          return t("amount.low", { min: money.format(min), gap: money.format(hint.gap) });
        }
        if (hint.side === "max") {
          return t("amount.high", { max: money.format(max), gap: money.format(hint.gap) });
        }
        if (hint.min !== null && hint.max !== null) {
          return t("amount.range", { min: money.format(min), max: money.format(max) });
        }
        return hint.min === null
          ? t("amount.max", { max: money.format(max) })
          : t("amount.min", { min: money.format(min) });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <AsideTitle>{t("title")}</AsideTitle>
        <p role="status" className="text-sm text-fg-muted">
          {hints.length > 0 ? t("summary", { passed, total: hints.length }) : t("empty")}
        </p>
      </div>
      {hints.length > 0 ? (
        <ul aria-label={t("listLabel")} className="flex flex-col">
          {hints.map((hint) => {
            const Icon = hint.passed ? Check : X;
            return (
              <li
                key={hint.code}
                data-passed={hint.passed}
                className="flex gap-2.5 border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
                    hint.passed
                      ? "bg-success-soft text-fg-success"
                      : "bg-danger-soft text-fg-danger",
                  )}
                >
                  <Icon className="size-3.5" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm font-medium text-fg">
                    <span>
                      <span className="sr-only">{t(hint.passed ? "met" : "unmet")}: </span>
                      {t(`rules.${hint.code}`)}
                    </span>
                    <span className="tabular-nums">{value(hint)}</span>
                  </p>
                  <p className={cn("text-xs", hint.passed ? "text-fg-muted" : "text-fg-danger")}>
                    {note(hint)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
