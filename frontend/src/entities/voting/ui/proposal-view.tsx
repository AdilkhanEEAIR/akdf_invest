"use client";

import { useLocale, useTranslations } from "next-intl";
import { numberFormat } from "@/shared/lib";
import type { VotingRound } from "../model/schema";

export function ProposalView({ proposal }: { proposal: VotingRound["proposal"] }) {
  const t = useTranslations("entities.voting");
  const locale = useLocale();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const share = numberFormat(locale, { maximumFractionDigits: 2 });

  return (
    <dl className="grid grid-cols-2 gap-3 rounded-xl bg-sunken p-4 text-sm">
      <div>
        <dt className="text-fg-muted">{t("amount")}</dt>
        <dd className="text-lg font-semibold text-fg tabular-nums">
          {money.format(proposal.amount)}
        </dd>
      </div>
      <div>
        <dt className="text-fg-muted">{t("share")}</dt>
        <dd className="text-lg font-semibold text-fg tabular-nums">
          {share.format(proposal.share_percent)}%
        </dd>
      </div>
      <div className="col-span-2">
        <dt className="text-fg-muted">{t("rationale")}</dt>
        <dd className="whitespace-pre-line text-fg">{proposal.rationale}</dd>
      </div>
      {proposal.conditions ? (
        <div className="col-span-2">
          <dt className="text-fg-muted">{t("conditions")}</dt>
          <dd className="whitespace-pre-line text-fg">{proposal.conditions}</dd>
        </div>
      ) : null}
    </dl>
  );
}
