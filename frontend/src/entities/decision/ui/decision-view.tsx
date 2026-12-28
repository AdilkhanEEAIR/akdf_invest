"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn, dateTimeFormat, numberFormat } from "@/shared/lib";
import { StateGlyph, surfaceClass } from "@/shared/ui";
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
      className={cn(surfaceClass, "flex flex-col gap-2 p-6 text-sm text-fg")}
    >
      <h2
        id="decision-title"
        className="flex items-center gap-2 text-xl font-semibold tracking-tight"
      >
        <StateGlyph
          tone={approved ? "good" : "bad"}
          state={approved ? "done" : "failed"}
          className="size-5"
        />
        {t(`outcomes.${decision.outcome}`)}
      </h2>
      <p className="text-xs">{date.format(new Date(decision.created_at))}</p>
      {approved && decision.approved_amount !== null ? (
        <p>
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
    </section>
  );
}
