"use client";

import { CircleCheck, CircleX } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn, dateTimeFormat, numberFormat } from "@/shared/lib";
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
      className={cn(
        "flex flex-col gap-2 rounded-2xl p-6 text-sm",
        approved ? "bg-success-soft text-fg-success" : "bg-danger-soft text-fg-danger",
      )}
    >
      <h2
        id="decision-title"
        className="flex items-center gap-2 text-xl font-semibold tracking-tight"
      >
        {approved ? (
          <CircleCheck aria-hidden="true" className="size-6" />
        ) : (
          <CircleX aria-hidden="true" className="size-6" />
        )}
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
