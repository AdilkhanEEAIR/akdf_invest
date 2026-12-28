"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn, numberFormat } from "@/shared/lib";
import { wellClass } from "@/shared/ui";
import type { VotingRound } from "../model/schema";

interface ProposalViewProps {
  proposal: VotingRound["proposal"];
  withRationale?: boolean;
}

export function ProposalView({ proposal, withRationale = true }: ProposalViewProps) {
  const t = useTranslations("entities.voting");
  const locale = useLocale();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const share = numberFormat(locale, { maximumFractionDigits: 2 });

  return (
    <dl className={cn(wellClass, "grid grid-cols-2 gap-4 text-sm")}>
      <div>
        <dt className="text-fg-muted">{t("amount")}</dt>
        <dd className="font-serif text-2xl leading-8 font-semibold text-fg">
          {money.format(proposal.amount)}
        </dd>
      </div>
      <div>
        <dt className="text-fg-muted">{t("share")}</dt>
        <dd className="font-serif text-2xl leading-8 font-semibold text-fg">
          {share.format(proposal.share_percent)}%
        </dd>
      </div>
      {withRationale ? (
        <div className="col-span-2">
          <dt className="text-fg-muted">{t("rationale")}</dt>
          <dd className="whitespace-pre-line text-fg">{proposal.rationale}</dd>
        </div>
      ) : null}
      {proposal.conditions ? (
        <div className="col-span-2">
          <dt className="text-fg-muted">{t("conditions")}</dt>
          <dd className="whitespace-pre-line text-fg">{proposal.conditions}</dd>
        </div>
      ) : null}
    </dl>
  );
}
