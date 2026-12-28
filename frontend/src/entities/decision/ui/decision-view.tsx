"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn, dateTimeFormat, numberFormat } from "@/shared/lib";
import { StateGlyph, surfaceClass, wellClass } from "@/shared/ui";
import type { Decision } from "../model/schema";

export function DecisionView({ decision }: { decision: Decision }) {
  const t = useTranslations("entities.decision");
  const locale = useLocale();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const date = dateTimeFormat(locale, { dateStyle: "long" });
  const approved = decision.outcome === "approved";

  return (
    <section
      aria-labelledby="decision-title"
      className={cn(surfaceClass, "flex flex-col text-sm text-fg")}
    >
      <div className="flex items-center gap-4 rounded-t-xl border-b border-line bg-page px-6 py-5">
        <StateGlyph
          tone={approved ? "good" : "bad"}
          state={approved ? "done" : "failed"}
          className="size-10"
        />
        <div className="flex min-w-0 flex-col">
          <h2 id="decision-title" className="font-serif text-2xl leading-8 font-semibold">
            {t(`outcomes.${decision.outcome}`)}
          </h2>
          <p className="text-fg-muted">{date.format(new Date(decision.created_at))}</p>
        </div>
      </div>
      <div className="flex flex-col gap-4 p-6">
        {approved && decision.approved_amount !== null ? (
          <p className={cn(wellClass, "font-serif text-lg font-semibold")}>
            {t("terms", {
              amount: money.format(decision.approved_amount),
              share: String(decision.approved_share_percent ?? "—"),
            })}
          </p>
        ) : null}
        {decision.rationale ? (
          <p>
            <span className="font-medium">{t("rationale")}: </span>
            {decision.rationale}
          </p>
        ) : null}
        {decision.reasons.length > 0 ? (
          <div>
            <p className="font-medium">{t("reasons")}</p>
            <ul className="list-disc pl-5">
              {decision.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {decision.conditions ? (
          <p>
            <span className="font-medium">{t("conditions")}: </span>
            {decision.conditions}
          </p>
        ) : null}
      </div>
    </section>
  );
}
