"use client";

import { useTranslations } from "next-intl";
import type { Application } from "@/entities/application";
import { ProposalView, RoundVotes, type VotingRound } from "@/entities/voting";
import { ReturnToAnalystButton, VoteForm } from "@/features/board-vote";

export function VotingPanel({
  application,
  round,
}: {
  application: Application;
  round: VotingRound;
}) {
  const t = useTranslations("widgets.voting-panel");
  const tVoting = useTranslations("entities.voting");

  return (
    <section
      aria-labelledby="voting-title"
      className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id="voting-title" className="text-lg font-semibold text-fg">
          {t(round.can_vote ? "titleMine" : "title", { position: round.position })}
        </h2>
        <p className="text-sm text-fg-muted">
          {t("progress", {
            voted: round.voted,
            members: round.members.length,
            quorum: round.quorum,
          })}
        </p>
      </div>
      <ProposalView proposal={round.proposal} withRationale={!round.can_vote} />
      {round.can_vote ? (
        <>
          <VoteForm application={application} />
          <p className="text-sm text-fg-muted">{t("hidden")}</p>
          <div className="text-sm">
            <h3 className="text-fg-muted">{tVoting("rationale")}</h3>
            <p className="whitespace-pre-line text-fg">{round.proposal.rationale}</p>
          </div>
        </>
      ) : null}
      {round.my_vote ? (
        <p role="status" className="rounded-lg bg-sunken px-3 py-2 text-sm text-fg">
          {t("waiting")}
        </p>
      ) : null}
      <RoundVotes round={round} />
      {round.can_vote || round.my_vote ? (
        <div className="border-t border-line pt-4">
          <ReturnToAnalystButton application={application} />
        </div>
      ) : (
        <p className="text-sm text-fg-muted">{t("outsider")}</p>
      )}
    </section>
  );
}
