"use client";

import { Vote } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ProposalView, RoundVotes, type VotingRound } from "@/entities/voting";
import { DissentButton } from "@/features/vote-dissent";
import { Link } from "@/shared/i18n";
import { dateTimeFormat } from "@/shared/lib";
import { insetClass, Panel } from "@/shared/ui";

export function ClosedRounds({
  rounds,
  protocolHref,
  applicationId,
}: {
  rounds: VotingRound[];
  protocolHref?: string;
  applicationId?: string;
}) {
  const t = useTranslations("widgets.voting-panel");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { dateStyle: "medium" });
  const closed = rounds.filter((round) => round.closed_at !== null);

  if (closed.length === 0) {
    return null;
  }
  return (
    <Panel id="rounds-title" title={t("closedTitle")} icon={Vote} count={closed.length}>
      {closed.map((round) => (
        <details
          key={round.position}
          open={round.position === rounds[0]?.position}
          className={insetClass}
        >
          <summary className="cursor-pointer text-sm font-semibold text-fg">
            {t("roundSummary", {
              position: round.position,
              result: t(`results.${round.result ?? "withdrawn"}`),
              date: round.closed_at ? date.format(new Date(round.closed_at)) : "—",
            })}
          </summary>
          <div className="mt-4 flex flex-col gap-4">
            <ProposalView proposal={round.proposal} />
            <RoundVotes round={round} />
            {applicationId ? <DissentButton applicationId={applicationId} round={round} /> : null}
            {protocolHref && round === closed[0] ? (
              <Link
                href={protocolHref}
                className="w-fit text-sm font-semibold text-fg-brand underline underline-offset-4"
              >
                {t("protocol")}
              </Link>
            ) : null}
          </div>
        </details>
      ))}
    </Panel>
  );
}
