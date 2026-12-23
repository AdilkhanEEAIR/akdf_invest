"use client";

import { useLocale, useTranslations } from "next-intl";
import { ProposalView, RoundVotes, type VotingRound } from "@/entities/voting";
import { dateTimeFormat } from "@/shared/lib";

export function ClosedRounds({ rounds }: { rounds: VotingRound[] }) {
  const t = useTranslations("widgets.voting-panel");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { dateStyle: "medium" });
  const closed = rounds.filter((round) => round.closed_at !== null);

  if (closed.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="rounds-title" className="flex flex-col gap-3">
      <h2 id="rounds-title" className="text-xl font-semibold tracking-tight text-fg">
        {t("closedTitle")}
      </h2>
      {closed.map((round) => (
        <details
          key={round.position}
          open={round.position === rounds[0]?.position}
          className="rounded-xl border-2 border-line-card bg-surface p-4"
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
          </div>
        </details>
      ))}
    </section>
  );
}
