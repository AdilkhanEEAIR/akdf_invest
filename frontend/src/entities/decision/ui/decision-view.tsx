"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import type { Decision } from "../model/schema";

export function DecisionView({ decision }: { decision: Decision }) {
  const t = useTranslations("entities.decision");
  const locale = useLocale();
  const money = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long" });
  const approved = decision.outcome === "approved";

  return (
    <section
      aria-labelledby="decision-title"
      className={cn(
        "flex flex-col gap-2 rounded-lg border p-4 text-sm",
        approved ? "border-emerald-600/40 bg-emerald-50" : "border-destructive/40 bg-red-50",
      )}
    >
      <h2 id="decision-title" className="text-lg font-semibold">
        {t(`outcomes.${decision.outcome}`)}
      </h2>
      <p className="text-xs text-muted-foreground">{date.format(new Date(decision.created_at))}</p>
      {approved && decision.approved_amount !== null ? (
        <p>
          {t("terms", {
            amount: money.format(decision.approved_amount),
            share: String(decision.approved_share_percent ?? "—"),
          })}
        </p>
      ) : null}
      <p>
        <span className="font-medium">{t("rationale")}: </span>
        {decision.rationale}
      </p>
      {decision.conditions ? (
        <p>
          <span className="font-medium">{t("conditions")}: </span>
          {decision.conditions}
        </p>
      ) : null}
    </section>
  );
}
