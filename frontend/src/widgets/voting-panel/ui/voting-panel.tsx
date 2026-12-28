"use client";

import { useTranslations } from "next-intl";
import type { Application } from "@/entities/application";
import { ProposalView, RoundVotes, VoteSeats, type VotingRound } from "@/entities/voting";
import { ReturnToAnalystButton, VoteForm } from "@/features/board-vote";
import { cn } from "@/shared/lib";
import { Panel, StateGlyph, wellClass } from "@/shared/ui";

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
    <Panel
      id="voting-title"
      title={t(round.can_vote ? "titleMine" : "title", { position: round.position })}
      description={t("progress", {
        voted: round.voted,
        members: round.members.length,
        quorum: round.quorum,
      })}
    >
      <VoteSeats voted={round.voted} members={round.members.length} />
      <ProposalView proposal={round.proposal} withRationale={!round.can_vote} />
      {round.can_vote ? (
        <>
          <VoteForm application={application} />
          <p className="text-sm text-fg-muted">{t("hidden")}</p>
          <div className="text-sm">
            <h3 className="font-semibold text-fg">{tVoting("rationale")}</h3>
            <p className="whitespace-pre-line text-fg">{round.proposal.rationale}</p>
          </div>
        </>
      ) : null}
      {round.my_vote ? (
        <p
          role="status"
          className={cn(wellClass, "flex items-center gap-2.5 py-3 text-sm font-medium text-fg")}
        >
          <StateGlyph tone="good" state="done" />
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
    </Panel>
  );
}
